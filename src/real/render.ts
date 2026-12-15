import { clamp, cross, dot, type Point } from '../math.ts'

/** Standalone perspective renderer. Metres, not the paper scene's layout units.
 * Each batch is a triangle list of x, height, south, image u, image v. */
export type Layer = {
  vertices: Float32Array
  image: HTMLImageElement
  light?: number
  terrain?: boolean
  surface?: HTMLCanvasElement
}
export type Orbit = { yaw: number; tilt: number; zoom: number; center: Point }
export function camera(o: Orbit, w: number, h: number) {
  const ca = Math.cos(o.yaw),
    sa = Math.sin(o.yaw),
    ct = Math.cos(o.tilt)
  const right: Point = [ca, 0, -sa],
    eye: Point = [sa * ct, Math.sin(o.tilt), ca * ct]
  const up = cross(eye, right)
  const distance = 88
  const focal = distance * Math.min(w / 75, h / 54) * o.zoom
  const row = (v: Point, scale: number, add = 0) => [
    scale * v[0],
    scale * v[1],
    scale * v[2],
    add - scale * dot(v, o.center),
  ]
  return { x: row(right, focal), y: row(up, -focal), z: row(eye, -1, distance) }
}
type Pixels = { width: number; height: number; data: Uint8ClampedArray }
type Texture = HTMLImageElement | HTMLCanvasElement
const textures = new WeakMap<Texture, Pixels>()
function read(image: Texture) {
  let tex = textures.get(image)
  if (tex) return tex
  if (image instanceof HTMLCanvasElement) {
    const map = image.getContext('2d')!.getImageData(0, 0, image.width, image.height)
    textures.set(image, map)
    return map
  }
  const surface = document.createElement('canvas')
  const w = (surface.width = image.naturalWidth),
    h = (surface.height = image.naturalHeight)
  const ctx = surface.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  tex = ctx.getImageData(0, 0, w, h)
  textures.set(image, tex)
  surface.width = 0
  return tex
}

export function raster(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let image: ImageData, depth: Float32Array
  return (layers: Layer[], pose: Orbit, w: number, h: number) => {
    if (!image || w !== image.width || h !== image.height) {
      canvas.width = w
      canvas.height = h
      image = ctx.createImageData(w, h)
      depth = new Float32Array(w * h)
    }
    const { x, y, z } = camera(pose, w, h)
    const rgb = image.data
    depth.fill(0)
    rgb.fill(0)
    const p = new Float64Array(15)
    for (const layer of layers) {
      const terrain = layer.terrain
      const v = layer.vertices
      const { width: tw, height: th, data } = read(layer.surface ?? layer.image)
      const light = layer.light ?? 1
      for (let i = 0; i < v.length; i += 15) {
        let near = false
        for (let j = 0; j < 15; j += 5) {
          const a = v[i + j],
            b = v[i + j + 1],
            c = v[i + j + 2]
          const d = z[0] * a + z[1] * b + z[2] * c + z[3]
          if (d < 1) {
            near = true
            break
          }
          const r = 1 / d
          p[j] = w * 0.5 + (x[0] * a + x[1] * b + x[2] * c + x[3]) * r
          p[j + 1] = h * 0.5 + (y[0] * a + y[1] * b + y[2] * c + y[3]) * r
          p[j + 2] = r
          p[j + 3] = r * v[i + j + 3] * tw
          p[j + 4] = r * v[i + j + 4] * th
        }
        if (near) continue
        let a = 0,
          b = 5,
          c = 10
        if (p[1] > p[6]) {
          a = 5
          b = 0
        }
        if (p[b + 1] > p[11]) {
          c = b
          b = 10
        }
        if (p[a + 1] > p[b + 1]) {
          const k = a
          a = b
          b = k
        }
        const top = p[a + 1],
          mid = p[b + 1],
          bottom = p[c + 1]
        if (bottom < 0 || top >= h) continue
        const ax = p[a],
          dx = p[b] - ax,
          dy = mid - top,
          ex = p[c] - ax,
          ey = bottom - top
        const area = dx * ey - dy * ex
        if (Math.abs(area) < 1e-7) continue
        const slope = ex / ey,
          s1 = dy ? dx / dy : 0,
          s2 = bottom > mid ? (p[c] - p[b]) / (bottom - mid) : 0
        // Interpolate inverse depth and UV divided by depth in screen space.
        const k1 = ey / area,
          k2 = -dy / area
        const dd = (p[b + 2] - p[a + 2]) * k1 + (p[c + 2] - p[a + 2]) * k2
        const du = (p[b + 3] - p[a + 3]) * k1 + (p[c + 3] - p[a + 3]) * k2
        const dv = (p[b + 4] - p[a + 4]) * k1 + (p[c + 4] - p[a + 4]) * k2
        const endY = Math.min(Math.ceil(bottom), h)
        for (let row = Math.max(0, Math.ceil(top)); row < endY; row++) {
          const base = ax + (row - top) * slope
          const other = row < mid ? ax + (row - top) * s1 : p[b] + (row - mid) * s2
          const x0 = Math.max(0, Math.ceil(Math.min(base, other)))
          const x1 = Math.min(w, Math.ceil(Math.max(base, other)))
          if (x0 >= x1) continue
          const f = (row - top) / ey
          let d = p[a + 2] + (p[c + 2] - p[a + 2]) * f + (x0 - base) * dd
          let u = p[a + 3] + (p[c + 3] - p[a + 3]) * f + (x0 - base) * du
          let t = p[a + 4] + (p[c + 4] - p[a + 4]) * f + (x0 - base) * dv
          const stop = row * w + x1
          for (let index = row * w + x0; index < stop; index++, d += dd, u += du, t += dv) {
            if (d <= depth[index]) continue
            depth[index] = d
            const s = 1 / d
            const tx = clamp(u * s - 0.5, 0, tw - 1.001),
              ty = clamp(t * s - 0.5, 0, th - 1.001)
            const ix = tx | 0,
              iy = ty | 0,
              sx = tx - ix,
              sy = ty - iy
            const source = (iy * tw + ix) * 4,
              dest = index * 4
            const l0 = (1 - sx) * (1 - sy) * light,
              l1 = sx * (1 - sy) * light,
              l2 = (1 - sx) * sy * light,
              l3 = sx * sy * light
            for (let ch = 0; ch < 3; ch++) {
              const j = source + ch
              rgb[dest + ch] =
                data[j] * l0 + data[j + 4] * l1 + data[j + tw * 4] * l2 + data[j + tw * 4 + 4] * l3
            }
            rgb[dest + 3] = terrain ? 2040 * Math.min(tx / tw, ty / th, 1 - tx / tw, 1 - ty / th) : 255
          }
        }
      }
    }
    ctx.putImageData(image, 0, 0)
  }
}
