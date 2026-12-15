import { random, type Point } from '../src/math.ts'

/** Relief on the paper, baked into the existing grey channel. Each tapered crease
 * has a narrow ridge and a wider return to flat. Use one field per projection
 * so a crease on the lawn continues across the adjoining riverbank segments. */
const creaseOpacity = 0.6
const creaseWidth = 0.51

interface Crease {
  x: number
  y: number
  dx: number
  dy: number
  length: number
  depth: number
  width: number
  bend: number
}
function roll(seed: number) {
  const rng = random(seed)
  const grid = new Map<number, Crease[]>()
  function add(x: number, y: number, angle: number, length: number, width: number, depth: number) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle)
    const c = { x, y, dx, dy, length, width, depth, bend: (rng() - 0.5) * 0.081 }
    const radius = length + 0.4
    for (let i = Math.floor(x - radius); i <= x + radius; i++)
      for (let j = Math.floor(y - radius); j <= y + radius; j++) {
        const index = i + j * 100
        if (!grid.has(index)) grid.set(index, [])
        grid.get(index)!.push(c)
      }
  }
  for (let i = -6; i < 6; i++)
    for (let j = -5; j < 5; j++) {
      const a = 3.14 * rng(),
        x = i + rng(),
        y = j + rng()
      add(
        x,
        y,
        a,
        0.57 + rng() * 0.871,
        0.083 + rng() * 0.134,
        (rng() < 0.5 ? 1 : -1) * (0.054 + rng() * 0.052),
      )
      if (rng() < 0.57) add(x + 0.18, y - 0.15, a + 0.61, 0.23 + rng() * 0.53, 0.071, rng() * 0.039 + 0.032)
    }
  return (x: number, y: number) => {
    let sum = 0
    const list = grid.get(Math.floor(x) + 100 * Math.floor(y))
    if (!list) return 0
    for (const c of list) {
      const u = x - c.x,
        v = y - c.y
      const t = (u * c.dx + v * c.dy) / c.length
      if (t <= -1 || t >= 1) continue
      const taper = 1 - t * t
      const d =
        (v * c.dx - u * c.dy + c.bend * (Math.abs(t + 0.31) - 0.28)) /
        (c.width * creaseWidth * (0.48 + 0.52 * taper))
      if (d <= -2 || d >= 2) continue
      const distance = Math.abs(d)
      sum +=
        c.depth *
        taper *
        taper *
        (d < 0 ? -1 : 1) *
        Math.min(1, distance * 6) *
        ((1 - distance * 0.5) ** 4 + 0.075 * (1 - distance * 0.5))
    }
    return sum * creaseOpacity
  }
}
const horizontal = roll(143),
  vertical = roll(81),
  side = roll(195)
export function crease(normal: Point, x: number, y: number, z: number) {
  if (Math.abs(normal[1]) > 0.68) return horizontal(x, z)
  return Math.abs(normal[2]) > 0.63 ? vertical(x, y) : side(z, y)
}
