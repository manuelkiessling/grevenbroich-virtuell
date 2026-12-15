import { clamp, random } from '../../src/math.ts'

// A cluster is made of small twigs with hundreds of individual leaf marks.
// Retain alpha so gaps in the crown survive both rendering and shadow baking.
export function leaves(size: number) {
  const rng = random(487)
  const data = Buffer.alloc(size * size * 4)
  function mark(x: number, y: number, r: number, angle: number, l: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (let i = Math.ceil(x - r); i <= x + r; i++)
      for (let j = Math.ceil(y - r); j <= y + r; j++) {
        if (i < 0 || j < 0 || i >= size || j >= size) continue
        const u = (i - x) * c + (j - y) * s,
          v = (j - y) * c - (i - x) * s
        if (u * u + 3 * v * v > r * r) continue
        const n = (j * size + i) * 4
        const light = clamp(l + (v < 0 ? 14 : -13), 27, 250)
        data[n] = light
        data[n + 1] = light
        data[n + 2] = light
        data[n + 3] = 255
      }
  }
  for (let i = 0; i < 100; i++) {
    const a = 2 * Math.PI * rng(),
      d = Math.sqrt(rng()) * 0.382
    const x = 0.5 + Math.cos(a) * d,
      y = 0.5 + Math.sin(a) * d
    const base = 78 + 56 * rng() + 55 * y
    for (let j = 0; j < 59; j++) {
      const b = 2 * Math.PI * rng(),
        r = Math.sqrt(rng()) * (0.078 + 0.063 * rng())
      mark(
        (x + r * Math.cos(b)) * size,
        (y + r * Math.sin(b)) * size,
        (0.009 + 0.009 * rng()) * size,
        b,
        base + 103 * (rng() - 0.5),
      )
    }
  }
  return data
}
