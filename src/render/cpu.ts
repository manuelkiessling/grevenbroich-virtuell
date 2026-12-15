import { STRIDE, type Batch, type Frame, type Renderer } from './format.ts'
import { variations } from './palette.ts'
import { grain, GRAIN } from './grain.ts'

/** Orthographic scan conversion for machines without a WebGL context. One depth
 * buffer, no scene graph traversal, identical geometry and lightmap as the GPU. */
export function software(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!
  const stock = grain(),
    mask = GRAIN - 1
  let image: ImageData, depth: Float32Array, active: HTMLImageElement | undefined
  let light: Uint8Array
  // Only for motion in the overview. At rest use the original 3D scan converter.
  // Never reuse a stamp across angle or scale changes.
  let cache: Stamp[] | undefined,
    lastKey = ''
  return {
    name: 'CPU',
    dispose() {
      active = undefined
    },
    render(batch, frame, width, height) {
      if (!image || canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        image = ctx.createImageData(width, height)
        depth = new Float32Array(width * height)
      }
      const tw = batch.light.width,
        th = batch.light.height
      if (active !== batch.light) {
        lastKey = ''
        const temp = document.createElement('canvas')
        temp.width = tw
        temp.height = th
        const surface = temp.getContext('2d')!
        surface.drawImage(batch.light, 0, 0)
        const rgba = surface.getImageData(0, 0, tw, th).data
        light = new Uint8Array(tw * th)
        for (let i = 0; i < light.length; i++) light[i] = rgba[4 * i]
        active = batch.light
      }
      const { pixels, tiles } = frame
      const zoom = Math.max(3, Math.min(8, Math.floor(13 / pixels)))
      if (frame.moving && tiles.length >= 140 && pixels < 5 && batch.detail === 0) {
        const key = [batch.detail, pixels, frame.eye[0], frame.eye[1], frame.eye[2]].join('/')
        if (key !== lastKey) {
          cache = templates(batch, frame, zoom)
          lastKey = key
        }
        stamp(cache!, frame, width, height, depth, image)
      } else {
        fill(batch, frame, width, height, depth, image)
      }
      ctx.putImageData(image, 0, 0)
    },
  }

  function fill(
    batch: Batch,
    frame: Frame,
    width: number,
    height: number,
    depth: Float32Array,
    image: ImageData,
    materials?: Uint16Array,
    coefficients?: Float32Array,
  ) {
    const tw = batch.light.width,
      th = batch.light.height
    const { origin: o, right: r, up: u, eye: e, pixels } = frame
    const out = image.data
    depth.fill(-Infinity)
    out.fill(0)
    const p = new Float64Array(9)
    const choices = batch.unique ? [batch.vertices] : variations(batch.vertices)

    const control = batch.vertices
    // Only two orientations occur. Translation and paper colour live on the instances.
    for (const turn of [1, -1]) {
      const count = control.length / STRIDE
      const pos = new Float64Array(count * 3)
      for (let k = 0, j = 0; k < control.length; k += STRIDE, j += 3) {
        const x = control[k] * turn,
          y = control[k + 1],
          z = control[k + 2] * turn
        pos[j] = pixels * (x * r[0] + y * r[1] + z * r[2])
        pos[j + 1] = -pixels * (x * u[0] + y * u[1] + z * u[2])
        pos[j + 2] = x * e[0] + y * e[1] + z * e[2]
      }
      // Closest objects first. Resolve the two transparent table triangles last.
      for (let id = frame.tiles.length - 1; id >= 0; id--) {
        const tile = frame.tiles[id]
        if (tile.turn !== turn) continue
        const v = choices[tile.palette]
        const x = tile.x - o[0],
          y = -o[1],
          z = tile.z - o[2]
        const ox = width * 0.5 - 0.5 + pixels * (x * r[0] + y * r[1] + z * r[2])
        const oy = height * 0.5 - 0.5 - pixels * (x * u[0] + y * u[1] + z * u[2])
        const oz = x * e[0] + y * e[1] + z * e[2]
        for (let index = count - 9; index >= -6; index -= 3) {
          const fi = index < 0 ? count + index : index
          const i = fi * STRIDE
          for (let j = 0; j < 9; j += 3) {
            p[j] = pos[fi * 3 + j] + ox
            p[j + 1] = pos[fi * 3 + j + 1] + oy
            p[j + 2] = pos[fi * 3 + j + 2] + oz
          }
          const x0 = p[0],
            y0 = p[1],
            a = p[3] - x0,
            b = p[4] - y0,
            c = p[6] - x0,
            d = p[7] - y0
          const det = a * d - b * c
          if (Math.abs(det) < 0.01) continue
          const yMin = Math.max(0, Math.ceil(Math.min(y0, p[4], p[7]))),
            yMax = Math.min(height - 1, Math.max(y0, p[4], p[7]))
          const xMin = Math.max(0, Math.ceil(Math.min(x0, p[3], p[6]))),
            xMax = Math.min(width - 1, Math.max(x0, p[3], p[6]))
          if (yMin > yMax || xMin > xMax) continue
          const ds = d / det,
            dt = -b / det,
            z1 = p[5] - p[2],
            z2 = p[8] - p[2]
          const du = v[i + STRIDE + 3] - v[i + 3],
            dv = v[i + STRIDE + 4] - v[i + 4]
          const eu = v[i + STRIDE * 2 + 3] - v[i + 3],
            ev = v[i + STRIDE * 2 + 4] - v[i + 4]
          const dsx = (v[i + STRIDE + 8] - v[i + 8]) * GRAIN,
            dsy = (v[i + STRIDE + 9] - v[i + 9]) * GRAIN
          const dtx = (v[i + STRIDE * 2 + 8] - v[i + 8]) * GRAIN,
            dty = (v[i + STRIDE * 2 + 9] - v[i + 9]) * GRAIN
          const red = v[i + 5],
            green = v[i + 6],
            blue = v[i + 7]

          const ddx = (ds * du + dt * eu) * tw,
            ddy = (ds * dv + dt * ev) * th,
            dgx = ds * dsx + dt * dtx,
            dgy = ds * dsy + dt * dty,
            dz = ds * z1 + dt * z2
          const dp = -(ds + dt)
          const eps = 0.000001
          for (let y = yMin; y <= yMax; y++) {
            const s0 = ds * (xMin - x0) - (c / det) * (y - y0)
            const t0 = dt * (xMin - x0) + (a / det) * (y - y0)
            let left = 0,
              right = xMax - xMin
            // The three barycentric half-spaces give a single covered span per row.
            if (ds > 0) left = Math.max(left, (-eps - s0) / ds)
            else if (ds < 0) right = Math.min(right, (-eps - s0) / ds)
            else if (s0 < -eps) continue
            if (dt > 0) left = Math.max(left, (-eps - t0) / dt)
            else if (dt < 0) right = Math.min(right, (-eps - t0) / dt)
            else if (t0 < -eps) continue
            if (dp > 0) left = Math.max(left, (s0 + t0 - 1 - eps) / dp)
            else if (dp < 0) right = Math.min(right, (s0 + t0 - 1 - eps) / dp)
            else if (s0 + t0 > 1 + eps) continue
            left = Math.ceil(left)
            if (left > right) continue
            const s = s0 + ds * left,
              t = t0 + dt * left
            let j = y * width + xMin + left
            const end = j + Math.floor(right) - left
            let tx = (v[i + 3] + s * du + t * eu) * tw - 0.5,
              ty = (v[i + 4] + s * dv + t * ev) * th - 0.5
            if (!red) {
              for (; j <= end; j++, tx += ddx, ty += ddy) {
                if (depth[j] !== -Infinity) continue
                const ix = tx | 0,
                  iy = ty | 0,
                  f = tx - ix,
                  g = ty - iy,
                  l = iy * tw + ix
                const value =
                  (light[l] * (1 - f) + light[l + 1] * f) * (1 - g) +
                  (light[l + tw] * (1 - f) + light[l + tw + 1] * f) * g
                const k = j * 4
                out[k] = 62
                out[k + 1] = 41
                out[k + 2] = 20
                out[k + 3] = Math.max(out[k + 3], value * 0.94)
              }
              continue
            }
            let gx = v[i + 8] * GRAIN + s * dsx + t * dtx,
              gy = v[i + 9] * GRAIN + s * dsy + t * dty
            let z = p[2] + s * z1 + t * z2
            for (; j <= end; j++, tx += ddx, ty += ddy, gx += dgx, gy += dgy, z += dz) {
              if (z <= depth[j]) continue
              depth[j] = z
              const ix = tx | 0,
                iy = ty | 0,
                f = tx - ix,
                g = ty - iy,
                l = iy * tw + ix
              const value =
                (light[l] * (1 - f) + light[l + 1] * f) * (1 - g) +
                (light[l + tw] * (1 - f) + light[l + tw + 1] * f) * g
              const k = j * 4
              const grain =
                (stock[(gy & mask) * GRAIN + (gx & mask)] - 128) * 0.098 +
                (stock[((gy * 0.37) & mask) * GRAIN + ((gx * 0.37) & mask)] - 128) * 0.103
              const shade = 28 + 0.97 * value + grain,
                inv = 255 - value
              out[k] = red * shade + inv * 0.006 + grain * 0.25
              out[k + 1] = green * shade + inv * 0.026 + grain * 0.25
              out[k + 2] = blue * shade + inv * 0.067 + grain * 0.25
              out[k + 3] = 255
              if (materials) {
                materials[j] = i + 5
                coefficients![j] = shade
              }
            }
          }
        }
      }
    }
  }

  // Render one depth + colour field per orientation, with multiple samples
  // per pixel. Recolour the lit faces after projection instead of rasterising
  // the mesh separately for each palette. The same fields serve every pan.
  function templates(batch: Batch, frame: Frame, zoom: number) {
    const pixels = frame.pixels * zoom
    const { right: r, up: u } = frame
    const width = 2 * Math.ceil((8 * Math.abs(r[0]) + 6 * Math.abs(r[2])) * pixels)
    const height =
      2 *
      Math.ceil(
        Math.max(
          8 * Math.abs(u[0]) + 6 * Math.abs(u[2]) + 0.45 * u[1],
          5 * Math.abs(u[0]) + 3.6 * Math.abs(u[2]) + 3.25 * u[1],
        ) * pixels,
      )
    const size = width * height
    return [1, -1].map((turn, index) => {
      const slot = cache?.[index]
      const prev = slot && slot.depth.length >= size ? slot : undefined
      const image = prev?.image ?? ctx.createImageData(width, height)
      const depth = prev?.depth ?? new Float32Array(size)
      const materials = prev?.materials ?? new Uint16Array(size),
        coefficients = prev?.coefficients ?? new Float32Array(size)
      materials.fill(0)
      fill(
        batch,
        { ...frame, origin: [0, 0, 0], tiles: [{ x: 0, z: 0, palette: 0, turn }], pixels },
        width,
        height,
        depth,
        image,
        materials,
        coefficients,
      )
      const options = variations(batch.vertices)
      const colors = options.map((v, id) => {
        const bytes = prev
          ? new Uint8ClampedArray(prev.colors[id].buffer)
          : new Uint8ClampedArray(image.data.length)
        bytes.set(image.data)
        if (id)
          for (let j = 0; j < size; j++) {
            const index = materials[j]
            if (index === 0) continue
            for (let k = 0; k < 3; k++) {
              bytes[4 * j + k] += (v[index + k] - options[0][index + k]) * coefficients[j]
            }
          }
        return new Uint32Array(bytes.buffer)
      })
      return { width, height, zoom, colors, depth, image, materials, coefficients }
    })
  }
}
type Stamp = {
  width: number
  height: number
  zoom: number
  colors: Uint32Array[]
  depth: Float32Array
  image: ImageData
  materials: Uint16Array
  coefficients: Float32Array
}
function stamp(
  cache: Stamp[],
  frame: Frame,
  width: number,
  height: number,
  depth: Float32Array,
  image: ImageData,
) {
  const out = new Uint32Array(image.data.buffer)
  out.fill(0)
  depth.fill(-Infinity)
  const { right: r, up: u, eye: e, origin: o, pixels } = frame
  for (const tile of frame.tiles) {
    const t = cache[tile.turn === 1 ? 0 : 1],
      src = t.colors[tile.palette]
    const x = tile.x - o[0],
      y = -o[1],
      z = tile.z - o[2]
    const ox = width * 0.5 + pixels * (x * r[0] + y * r[1] + z * r[2])
    const oy = height * 0.5 - pixels * (x * u[0] + y * u[1] + z * u[2])
    const oz = x * e[0] + y * e[1] + z * e[2]
    const sx = t.width / 2 + Math.floor((0.5 - ox) * t.zoom)
    const sy = t.height / 2 + Math.floor((0.5 - oy) * t.zoom)
    const x1 = Math.max(0, Math.ceil(-sx / t.zoom)),
      x2 = Math.min(width, Math.ceil((t.width - sx) / t.zoom))
    const y1 = Math.max(0, Math.ceil(-sy / t.zoom)),
      y2 = Math.min(height, Math.ceil((t.height - sy) / t.zoom))
    for (let row = y1; row < y2; row++) {
      let i = (sy + row * t.zoom) * t.width + sx + x1 * t.zoom
      const end = row * width + x2
      for (let j = row * width + x1; j < end; j++, i += t.zoom) {
        const value = src[i]
        if (!value) continue
        const local = t.depth[i]
        if (local === -Infinity) {
          if (depth[j] === -Infinity && value > out[j]) out[j] = value
        } else if (local + oz > depth[j]) {
          out[j] = value
          depth[j] = local + oz
        }
      }
    }
  }
}
