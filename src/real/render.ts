import { approachFactor, panGround } from '../navigation.ts'
import type { Range } from '../architecture/parts.ts'
import type { Material } from '../architecture/format.ts'
import { clamp, cross, dot, type Point } from '../math.ts'

/** Standalone perspective renderer. Metres, not the paper scene's layout units.
 * Each batch is a triangle list of x, height, south, image u, image v. */
export type Layer = {
  vertices: Float32Array
  image: HTMLImageElement
  ranges?: Range[]
  dynamic?: boolean
  shading?: Float32Array
  side?: -1 | 1
  detail?: { coords: Float32Array; image: HTMLImageElement; period: number; material: Material }
}
export type Orbit = {
  yaw: number
  tilt: number
  zoom: number
  center: Point
  distance?: number
  perspective?: number
}
export const defaultDistance = 88
export const bounds = [-28, -19, 22, 23] as const
export function travelOrbit(o: Orbit, right: number, forward: number, w: number, h: number) {
  const pixels = o.zoom * Math.min(w / 75, h / 54)
  if (right) o.center = panGround(o.center, o.yaw, right / pixels, 0, bounds)
  if (!forward) return
  // Change eye position, not the lens. With a fixed focal length, objects
  // at different depths change apparent size by different amounts.
  const from = o.distance ?? defaultDistance
  const lens = from * o.zoom
  o.distance = clamp(from / approachFactor(forward), Math.max(36, lens / 5.2), Math.min(150, lens / 0.73))
  o.zoom = lens / o.distance
}
export function camera(o: Orbit, w: number, h: number) {
  const ca = Math.cos(o.yaw),
    sa = Math.sin(o.yaw),
    ct = Math.cos(o.tilt)
  const right: Point = [ca, 0, -sa],
    eye: Point = [sa * ct, Math.sin(o.tilt), ca * ct]
  const up = cross(eye, right)
  const distance = o.distance ?? defaultDistance
  const focal = distance * Math.min(w / 75, h / 54) * o.zoom
  const row = (v: Point, scale: number, add = 0) => [
    scale * v[0],
    scale * v[1],
    scale * v[2],
    add - scale * dot(v, o.center),
  ]
  return { x: row(right, focal), y: row(up, -focal), z: row(eye, -(o.perspective ?? 1), distance) }
}
// A small view-dependent shift of the reflected sky band on glazing.
// Opaque materials remain fixed to the building.
export function reflection(layer: Layer, pose: Orbit) {
  return layer.detail?.material === 'glass'
    ? [0.46 * Math.sin(pose.yaw), 0.13 - 0.36 * Math.sin(pose.tilt)]
    : [0, 0]
}
type Pixels = { width: number; height: number; data: Uint8ClampedArray }
type Texture = HTMLImageElement
const textures = new WeakMap<Texture, Pixels>()
function read(image: Texture) {
  let tex = textures.get(image)
  if (tex) return tex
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

// Only material tiles repeat. Build a filtered level on demand and retain it
// for the next frame. The light atlas always samples its tightly packed charts 1:1.
const levels = new WeakMap<HTMLImageElement, Map<number, Pixels>>()
function tile(image: HTMLImageElement, target: number) {
  const size = clamp(2 ** Math.round(Math.log2(target)), 8, image.naturalWidth)
  if (size === image.naturalWidth) return read(image)
  if (!levels.has(image)) levels.set(image, new Map())
  const cache = levels.get(image)!
  if (!cache.has(size)) {
    const surface = document.createElement('canvas')
    surface.width = surface.height = size
    const ctx = surface.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, size, size)
    cache.set(size, ctx.getImageData(0, 0, size, size))
    surface.width = 0
  }
  return cache.get(size)!
}

export function raster(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let image: ImageData, depth: Float32Array
  // The moving parts share a depth test with the stationary scene. Reuse
  // both colour and depth only for an identical camera, size and time record.
  type Background = { rgb: Uint8ClampedArray; depth: Float32Array }
  const cache = new WeakMap<Layer[], { key: string; frames: Map<number, Background> }>()
  function triangles(layers: Layer[], pose: Orbit, w: number, h: number, moving: boolean) {
    const { x, y, z } = camera(pose, w, h)
    const rgb = image.data
    const p = new Float64Array(15),
      uv = new Float64Array(15)
    const ppm = Math.min(w / 75, h / 54) * pose.zoom
    for (const layer of layers) {
      const [rx, ry] = reflection(layer, pose)
      const detail = layer.detail
      const tex = detail && tile(detail.image, detail.period * ppm)
      const side = tex?.width ?? 0
      const mask = side - 1
      const cutout = detail?.material === 'canopy'
      const v = layer.vertices
      const { width: tw, height: th, data } = read(layer.image)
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
          if (detail) {
            const offset = ((i + j) / 5) * 2
            uv[j] = (detail.coords[offset] + rx) * r * side
            uv[j + 1] = (detail.coords[offset + 1] + ry) * r * side
          }
        }
        if (near || Math.max(p[0], p[5], p[10]) < 0 || Math.min(p[0], p[5], p[10]) >= w) continue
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
        if (bottom <= 0 || top >= h || Math.ceil(top) === Math.ceil(bottom)) continue
        const light = layer.shading?.[i / 5] ?? 1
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
        const ds = (uv[b] - uv[a]) * k1 + (uv[c] - uv[a]) * k2
        const dt = (uv[b + 1] - uv[a + 1]) * k1 + (uv[c + 1] - uv[a + 1]) * k2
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
          let mx = uv[a] + (uv[c] - uv[a]) * f + (x0 - base) * ds
          let my = uv[a + 1] + (uv[c + 1] - uv[a + 1]) * f + (x0 - base) * dt
          const stop = row * w + x1
          for (
            let index = row * w + x0;
            index < stop;
            index++, d += dd, u += du, t += dv, mx += ds, my += dt
          ) {
            if (d <= depth[index]) continue
            const s = 1 / d
            const sample = tex ? ((Math.floor(my * s) & mask) * side + (Math.floor(mx * s) & mask)) * 4 : 0
            if (tex && cutout && tex.data[sample + 3] < 115) continue
            depth[index] = d
            // Charts have a one-pixel guard. While dragging, take one light
            // sample rather than four. Keep filtered material levels active.
            if (moving) {
              const j = (((t * s) | 0) * tw + ((u * s) | 0)) * 4
              const out = index * 4
              rgb[out] = data[j] * light * (tex ? tex.data[sample] / 128 : 1)
              rgb[out + 1] = data[j + 1] * light * (tex ? tex.data[sample + 1] / 128 : 1)
              rgb[out + 2] = data[j + 2] * light * (tex ? tex.data[sample + 2] / 128 : 1)
              rgb[out + 3] = 255
              continue
            }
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
                (data[j] * l0 + data[j + 4] * l1 + data[j + tw * 4] * l2 + data[j + tw * 4 + 4] * l3) *
                (tex ? tex.data[sample + ch] / 128 : 1)
            }
            rgb[dest + 3] = 255
          }
        }
      }
    }
  }
  return (layers: Layer[], pose: Orbit, w: number, h: number, moving = false, pass?: -1 | 1) => {
    if (!image || w !== image.width || h !== image.height) {
      canvas.width = w
      canvas.height = h
      image = ctx.createImageData(w, h)
      depth = new Float32Array(w * h)
    }
    const rgb = image.data
    if (pass && moving) {
      const key = [
        w,
        h,
        pose.yaw,
        pose.tilt,
        pose.zoom,
        pose.distance,
        pose.perspective,
        ...pose.center,
      ].join()
      let view = cache.get(layers)
      if (!view || view.key !== key) {
        view = { key, frames: new Map() }
        cache.set(layers, view)
      }
      const frame = view.frames.get(pass)
      if (frame) {
        rgb.set(frame.rgb)
        depth.set(frame.depth)
      } else {
        depth.fill(0)
        rgb.fill(0)
        triangles(
          layers.filter((l) => l.side === pass),
          pose,
          w,
          h,
          moving,
        )
        view.frames.set(pass, { rgb: rgb.slice(), depth: depth.slice() })
      }
      triangles(
        layers.filter((l) => !l.side),
        pose,
        w,
        h,
        moving,
      )
    } else {
      depth.fill(0)
      rgb.fill(0)
      triangles(pass ? layers.filter((l) => !l.side || l.side === pass) : layers, pose, w, h, moving)
    }
    ctx.putImageData(image, 0, 0)
  }
}
