import { STRIDE, ranges, type Batch, type Frame, type Renderer } from './format.ts'
import { grain, GRAIN } from './grain.ts'

const textures = new WeakMap<HTMLImageElement, Uint8ClampedArray>()

/** One shared depth buffer for the board, buildings and individual landmarks. */
export function software(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!
  const stock = grain(),
    mask = GRAIN - 1
  let image: ImageData | undefined, depth: Float32Array
  return {
    name: 'CPU',
    dispose() {
      image = undefined
    },
    render(batches, frame, width, height) {
      if (!image || canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        image = ctx.createImageData(width, height)
        depth = new Float32Array(width * height)
      }
      depth.fill(-Infinity)
      image.data.fill(0)
      let triangles = 0
      for (const batch of batches) triangles += fill(batch, frame, width, height)
      ctx.putImageData(image, 0, 0)
      return triangles
    },
  }
  function fill(batch: Batch, frame: Frame, width: number, height: number) {
    const tw = batch.light.width,
      th = batch.light.height,
      row = tw * 4
    if (!textures.has(batch.light)) {
      const temp = document.createElement('canvas')
      temp.width = tw
      temp.height = th
      const surface = temp.getContext('2d')!
      surface.drawImage(batch.light, 0, 0)
      textures.set(batch.light, surface.getImageData(0, 0, tw, th).data)
      temp.width = 1
    }
    const light = textures.get(batch.light)!
    const { origin: o, right: r, up: u, eye: e, pixels } = frame
    const out = image!.data,
      v = batch.vertices
    const p = new Float64Array(9)
    let triangles = 0
    for (const { start, count } of ranges(batch, frame, width, height)) {
      triangles += count / 3
      for (let i = start * STRIDE; i < (start + count) * STRIDE; i += 3 * STRIDE) {
        for (let j = 0, k = i; j < 9; j += 3, k += STRIDE) {
          const x = v[k] - o[0],
            y = v[k + 1] - o[1],
            z = v[k + 2] - o[2]
          p[j] = width * 0.5 - 0.5 + pixels * (x * r[0] + y * r[1] + z * r[2])
          p[j + 1] = height * 0.5 - 0.5 - pixels * (x * u[0] + y * u[1] + z * u[2])
          p[j + 2] = x * e[0] + y * e[1] + z * e[2]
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
        const red = v[i + 5]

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
                l = (iy * tw + ix) * 4
              const value =
                (light[l] * (1 - f) + light[l + 4] * f) * (1 - g) +
                (light[l + row] * (1 - f) + light[l + row + 4] * f) * g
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
              l = (iy * tw + ix) * 4
            const a = (1 - f) * (1 - g),
              b = f * (1 - g),
              c = (1 - f) * g,
              d = f * g
            const k = j * 4
            const grain =
              (stock[(gy & mask) * GRAIN + (gx & mask)] - 128) * 0.098 +
              (stock[((gy * 0.37) & mask) * GRAIN + ((gx * 0.37) & mask)] - 128) * 0.103
            for (let ch = 0; ch < 3; ch++) {
              const index = l + ch
              const value =
                light[index] * a + light[index + 4] * b + light[index + row] * c + light[index + row + 4] * d
              out[k + ch] =
                v[i + 5 + ch] * (28 + 0.97 * value + grain) +
                (255 - value) * (ch === 0 ? 0.006 : ch === 1 ? 0.026 : 0.067) +
                grain * 0.25
            }
            out[k + 3] = 255
          }
        }
      }
    }
    return triangles
  }
}
