import { dot, random, unit, clamp, type Point } from '../../src/math.ts'
import { accumulate, shadows } from '../light.ts'
import type { Charts } from './mesh.ts'

// Accumulate the sun and the sky separately. The warm direct component falls
// away in shadow, leaving cooler diffuse light and indirect light near the ground.
export function daylight(atlas: Charts, foliage: Buffer) {
  const { width, height, cuts } = atlas
  const casters = { ...atlas, cuts: cuts.filter((c) => c.points.some((p) => p[1] > 0)) }
  const cutouts = new Map(cuts.filter((c) => c.material === 'canopy').map((c) => [c.points, foliage]))
  const sky = new Float32Array(width * height),
    sun = new Float32Array(width * height)
  const rng = random(871),
    extent = 102,
    size = 3072,
    depth = new Float32Array(size * size)
  const disk = 20,
    dome = 48
  for (let i = -disk; i < dome; i++) {
    const angle = i * 2.39996323,
      y = (i + 0.5) / dome
    const radius = i < 0 ? 0.035 * Math.sqrt(-i / disk) : Math.sqrt(1 - y * y)
    const x = radius * Math.cos(angle),
      z = radius * Math.sin(angle)
    const dir: Point = i < 0 ? unit([0.16 + x, 0.92, 1 + z]) : [x, y, z]
    const { u, v } = shadows(casters, dir, size, depth, extent, cutouts)
    const sample = { u, v, dir, size, width, depth, rng, energy: i < 0 ? sun : sky }
    for (const f of cuts) {
      const cosine = Math.abs(dot(f.normal, dir))
      const bias = Math.min(0.135, (0.74 * extent) / (size * Math.max(0.01, cosine)))
      accumulate(f, sample, cosine / (i < 0 ? disk : dome), bias, 0.9, i < 0 ? 0 : 5.4)
    }
  }
  const pixels = Buffer.alloc(3 * width * height)
  for (const f of cuts) {
    const base = [0, 2, 4].map((n) => parseInt(f.color.slice(n, n + 2), 16))
    const glass = f.material === 'glass',
      brick = f.material === 'brick'
    for (let j = 0; j < f.h; j++)
      for (let k = 0; k < f.w; k++) {
        const index = (j + f.y) * width + f.x + k
        const u = (k - 0.5) / f.scale,
          v = (j - 0.5) / f.scale
        const height = f.origin[1] + u * f.u[1] + v * f.v[1]
        const x = f.origin[0] + u * f.u[0] + v * f.v[0],
          z = f.origin[2] + u * f.u[2] + v * f.v[2]
        const grime = brick
          ? 1 -
            0.27 * Math.exp(-Math.max(height, 0) * 1.25) +
            0.032 * Math.sin(1.7 * x - 0.51 * z + 0.71 * Math.cos(height)) +
            0.022 * Math.sin(z * 1.6 + height * 1.33)
          : 1
        const ground = f.source.finish === 'lawn'
        const variation = ground
          ? 1 + 0.045 * Math.cos(x * 0.58 + Math.sin(z * 0.79)) + 0.07 * Math.sin(z * 0.38 + x * 0.18)
          : 1
        const haze =
          clamp((Math.hypot(x, z) - 34) / 30, 0, 1) ** 1.5 *
          (f.material === 'canopy' || f.source.finish === 'bark' ? 0.33 : 1)
        for (let ch = 0; ch < 3; ch++) {
          const diffuse = sky[index] * [0.78, 0.93, 1.14][ch]
          const direct = sun[index] * [1.18, 1.02, 0.82][ch]
          const light = glass
            ? 0.72 + 0.021 * height + 0.42 * sky[index]
            : f.material === 'canopy'
              ? 0.47 + 0.84 * sky[index] + 0.38 * sun[index]
              : Math.sqrt(0.074 + diffuse + direct) * grime * variation
          pixels[3 * index + ch] = Math.round(
            clamp((1 - haze) * base[ch] * light + haze * [176, 195, 186][ch], 0, 255),
          )
        }
      }
  }
  return pixels
}
