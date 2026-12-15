import { crease } from './creases.ts'
import { cross, dot, unit, plus, mul, random, type Point } from '../src/math.ts'
import type { Atlas } from './atlas.ts'

/** Orthographic shadow map from a point on the sky dome. A larger value is nearer the light. */
export function shadows(
  { cuts }: Atlas,
  dir: Point,
  size: number,
  depth: Float32Array,
  extent = 16,
  cutouts?: Map<Point[], Uint8Array>,
) {
  const u = mul(unit(cross([0, 1, 0], dir)), size / extent)
  const v = cross(dir, u)
  depth.fill(-100)
  for (const f of cuts) {
    if (f.color === 'floor') continue
    const mask = cutouts?.get(f.points)
    const points = f.points.map((q) => [dot(q, u) + size / 2, dot(q, v) + size / 2, dot(q, dir)])
    for (let i = 2; i < points.length; i++) {
      const [x, y, z] = points[0],
        [x1, y1, z1] = points[i - 1],
        [x2, y2, z2] = points[i]
      const a = x1 - x,
        b = y1 - y,
        c = x2 - x,
        d = y2 - y,
        det = a * d - b * c
      if (Math.abs(det) < 0.001) continue
      const minX = Math.max(0, Math.ceil(Math.min(x, x1, x2))),
        maxX = Math.min(size - 1, Math.max(x, x1, x2))
      const minY = Math.max(0, Math.ceil(Math.min(y, y1, y2))),
        maxY = Math.min(size - 1, Math.max(y, y1, y2))
      const dx = d / det,
        dy = -c / det,
        ex = -b / det,
        ey = a / det
      for (let k = minY; k <= maxY; k++) {
        let s = dx * (minX - x) + dy * (k - y),
          t = ex * (minX - x) + ey * (k - y)
        for (let l = minX; l <= maxX; l++, s += dx, t += ex) {
          if (s < 0 || t < 0 || s + t > 1) continue
          if (mask) {
            const x = Math.min(255, Math.floor((i === 2 ? s + t : s) * 256))
            const y = Math.min(255, Math.floor((i === 2 ? t : s + t) * 256))
            if (!mask[(y * 256 + x) * 4 + 3]) continue
          }
          const index = k * size + l
          depth[index] = Math.max(depth[index], z + (z1 - z) * s + (z2 - z) * t)
        }
      }
    }
  }
  return { u, v }
}

export function illuminate(atlas: Atlas, detail: number) {
  const { width, height, cuts } = atlas
  const energy = new Float32Array(width * height)
  const size = detail === 2 ? 1536 : 896
  const depth = new Float32Array(size * size)
  const sky = [16, 26, 54][detail],
    sun = [10, 18, 38][detail]
  const rng = random(71)
  // Low discrepancy samples over a large window light and the upper hemisphere.
  for (let i = -sun; i < sky; i++) {
    const angle = i * 2.39996323
    const y = (i + 0.5) / sky
    const r = i < 0 ? 0.147 * Math.sqrt(-i / sun) : Math.sqrt(1 - y * y)
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r
    const dir: Point = i < 0 ? unit([-0.78 + x, 1, 0.34 + z]) : [x, y, z]
    const { u, v } = shadows(atlas, dir, size, depth)
    const scale = i < 0 ? 0.619 / sun : 0.742 / sky
    for (const f of cuts) {
      const floor = f.color === 'floor'
      const cosine = dot(f.normal, dir)
      if (!f.twoSided && cosine <= 0) continue
      const weight = scale * Math.abs(cosine)
      const bias = Math.min(0.027, 8 / size / Math.max(0.05, Math.abs(cosine)))
      accumulate(
        f,
        { u, v, dir, size, width, depth, energy, rng },
        weight,
        bias,
        detail === 2 ? 0.8 : 0.55,
        i < 0 ? 0 : floor ? 2.9 : 3.26,
      )
    }
  }
  const result = new Uint8Array(energy.length)
  for (const f of cuts) {
    const floor = f.color === 'floor'
    const base = 0.111 + 0.077 * (1 - Math.max(f.normal[1], 0))
    for (let j = 0; j < f.h; j++)
      for (let k = 0; k < f.w; k++) {
        const i = (j + f.y) * width + f.x + k
        const value = floor
          ? Math.max(0, 0.842 - energy[i]) *
            Math.min(1, Math.min(j, k, f.h - j - 1, f.w - k - 1) / (0.95 * f.scale))
          : Math.sqrt(energy[i] + base)
        const x = (k - 0.5) / f.scale,
          y = (j - 0.5) / f.scale
        const { origin: o, u, v } = f
        const bend =
          floor || detail === 0
            ? 0
            : crease(
                f.normal,
                o[0] + x * u[0] + y * v[0],
                o[1] + x * u[1] + y * v[1],
                o[2] + x * u[2] + y * v[2],
              )
        result[i] = Math.round(255 * Math.min(1, value * (1 + bend)))
      }
  }
  return result
}

// Sample a light direction across one planar chart, including a half texel of guard space.
// A zero falloff gives direct visibility. For sky light, distant occluders contribute less.
export function accumulate(
  f: Atlas['cuts'][number],
  {
    u,
    v,
    dir,
    size,
    width,
    depth,
    energy,
    rng,
  }: {
    u: Point
    v: Point
    dir: Point
    size: number
    width: number
    depth: Float32Array
    energy: Float32Array
    rng: () => number
  },
  weight: number,
  bias: number,
  jitter: number,
  falloff: number,
) {
  const du = dot(f.u, u) / f.scale,
    dv = dot(f.u, v) / f.scale,
    dz = dot(f.u, dir) / f.scale
  const su = dot(f.v, u) / f.scale,
    sv = dot(f.v, v) / f.scale,
    sz = dot(f.v, dir) / f.scale
  const start = plus(
    f.origin,
    plus(
      mul(f.u, (-0.5 + jitter * (rng() - 0.5)) / f.scale),
      mul(f.v, (-0.5 + jitter * (rng() - 0.5)) / f.scale),
    ),
  )
  let a = dot(start, u) + size / 2 + 0.5,
    b = dot(start, v) + size / 2 + 0.5,
    c = dot(start, dir) + bias
  for (let j = 0; j < f.h; j++, a += su, b += sv, c += sz) {
    let px = a,
      py = b,
      pz = c,
      index = (j + f.y) * width + f.x
    for (let k = 0; k < f.w; k++, px += du, py += dv, pz += dz, index++) {
      const hit = px >= 0 && py >= 0 && px < size && py < size ? depth[(py | 0) * size + (px | 0)] - pz : -100
      if (hit <= 0) energy[index] += weight
      else if (falloff > 0) energy[index] += (weight * hit) / (hit + falloff)
    }
  }
}
