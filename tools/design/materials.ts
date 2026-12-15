import { clamp, random } from '../../src/math.ts'
import type { Material } from '../../src/architecture/format.ts'

const mod = (a: number, b: number) => a - b * Math.floor(a / b)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Periodic gradients and per-unit variation. Every tile wraps, including
// the half-bricks along the border. Middle grey leaves the light atlas intact.
function field(n: number, m: number, rng: () => number) {
  const values = Float32Array.from({ length: n * m }, () => rng() * 2 - 1)
  const cell = (x: number, y: number) => values[mod(y, m) * n + mod(x, n)]
  function noise(x: number, y: number) {
    x *= n
    y *= m
    const a = Math.floor(x),
      b = Math.floor(y)
    return mix(mix(cell(a, b), cell(a + 1, b), x - a), mix(cell(a, b + 1), cell(a + 1, b + 1), x - a), y - b)
  }
  return { cell, noise }
}
export function swatch(material: Exclude<Material, 'solid' | 'canopy'>, size: number) {
  const rng = random(838)
  const pixels = Buffer.alloc(size * size * 3)
  const low = field(8, 8, rng).noise,
    mid = field(32, 32, rng).noise,
    high = field(96, 96, rng).noise
  const [cols, rows] =
    material === 'brick'
      ? [16, 48]
      : material === 'slate'
        ? [17, 24]
        : material === 'tile'
          ? [19, 13]
          : [20, 32]
  const stone = field(cols, rows, rng).cell,
    tone = field(cols, rows, rng).cell
  const fibres = field(125, 3, rng).noise
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        a = low(u, v),
        b = mid(u, v),
        c = high(u, v),
        d = rng() - 0.5
      const grit = 10 * b + 14 * c + 21 * d
      let l = 128 + 10 * a + grit,
        red = 0,
        blue = 0
      if (material === 'brick' || material === 'slate' || material === 'paving' || material === 'tile') {
        const py = v * rows + 0.055 * c + 0.026 * d,
          row = Math.floor(py)
        const px = u * cols + (material === 'tile' ? 0 : (row % 2) * 0.5) + 0.028 * b + 0.015 * d,
          col = Math.floor(px)
        const s = px - col,
          t = py - row,
          depth = stone(col, row),
          pigment = tone(col, row)
        if (material === 'brick' || material === 'paving') {
          const brick = material === 'brick'
          const edge = Math.min(s * cols ** -1 * rows, ((1 - s) * rows) / cols, t, 1 - t)
          const joint = clamp(2 - 18 * edge + 0.6 * c + 0.31 * d, 0, 1)
          const bevel = edge < 0.17 ? (t < 0.5 ? -18 : 16) : 0
          l = mix(
            125 + (brick ? 27 : 9) * depth + grit + bevel + 10 * a,
            brick ? 164 + grit : 90 + grit,
            joint,
          )
          red = brick ? pigment * 11 - joint * 35 : 0
          blue = brick ? -pigment * 11 + joint * 26 : 0
        } else {
          const seam = Math.min(s, 1 - s)
          l = 131 + 14 * depth + 5 * pigment + 8 * a + grit * 0.55
          if (material === 'tile') l += 22 * Math.sin(2 * Math.PI * s)
          l += t < 0.09 ? 18 : t > 0.88 ? -48 : seam < 0.038 ? -29 : 0
        }
      } else if (material === 'wood') {
        l = 129 + fibres(u, v) * 16 + 7 * b + 11 * d - (mod(u * 14, 1) < 0.037 ? 27 : 0)
      } else if (material === 'grass') {
        l = 122 + 7 * a + 8 * b + 13 * c + 22 * d
        red = 6 * b
        blue = -7 * c
      } else if (material === 'glass') {
        // An uneven band of reflected treetops and bright sky.
        const sky = clamp(2.1 * Math.sin(v * 2 * Math.PI) + 0.58 * a + 0.29 * b + 0.29 * c, 0, 1)
        l = 95 + 77 * sky + 13 * a + 21 * b + 7 * c
        blue = sky * 4
      }
      const offset = (y * size + x) * 3
      pixels[offset] = clamp(l + red, 0, 255)
      pixels[offset + 1] = clamp(l, 0, 255)
      pixels[offset + 2] = clamp(l + blue, 0, 255)
    }
  return pixels
}
