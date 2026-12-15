import { random } from '../math.ts'
export const GRAIN = 512
/** Seamless paper stock. Fine tooth, cloudy pulp and a scattering of fine fibres. */
export function grain() {
  const rng = random(115)
  const field = new Float32Array(GRAIN * GRAIN)
  const id = (x: number, y: number) => (y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))
  for (const [size, weight] of [
    [1, 104],
    [2, 56],
    [5, 30],
    [16, 18],
    [64, 14],
  ]) {
    const n = Math.floor(GRAIN / size)
    const knots = Float32Array.from({ length: n * n }, () => rng() - 0.5)
    function sample(x: number, y: number) {
      return knots[(y % n) * n + (x % n)]
    }
    for (let i = 0; i < field.length; i++) {
      const u = ((i % GRAIN) * n) / GRAIN,
        v = (((i / GRAIN) | 0) * n) / GRAIN
      const x = u | 0,
        y = v | 0,
        du = u - x,
        dv = v - y
      field[i] +=
        weight *
        ((sample(x, y) * (1 - du) + sample(x + 1, y) * du) * (1 - dv) +
          (sample(x, y + 1) * (1 - du) + sample(x + 1, y + 1) * du) * dv)
    }
  }
  for (let i = 0; i < 4600; i++) {
    const x = rng() * GRAIN,
      y = rng() * GRAIN,
      angle = rng() * 6.28,
      stroke = rng() * 13 + 2
    const a = Math.sin(angle),
      b = Math.cos(angle)
    for (let j = 0; j < stroke; j++) {
      const u = Math.floor(x + a * j),
        v = Math.floor(y + b * j)
      const weight = Math.sin((Math.PI * j) / stroke)
      field[id(u, v)] -= 38 * weight
      field[id(u + 1, v + 1)] += 33 * weight
    }
  }
  return new Uint8Array(new Uint8ClampedArray(field.map((v) => v + 128)).buffer)
}
