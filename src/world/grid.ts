import { random } from '../math.ts'
import type { Frame } from '../render/format.ts'

export const stepX = 11.42,
  stepZ = 8.62
export const centre: [number, number, number] = [stepX / 2, 0.54, stepZ / 2]
export const layouts = 8
export interface Tile {
  x: number
  z: number
  turn: number
  palette: number
}
export const reference: Tile = { x: 0, z: 0, turn: 1, palette: 0 }

function arrange() {
  const rng = random(1294),
    world: Tile[] = []
  for (let row = 0; row < 32; row++)
    for (let col = 0; col < 32; col++) {
      if (Math.min(row, 31 - row) + Math.min(col, 31 - col) < 3) continue
      world.push(
        row === 15 && col === 15
          ? reference
          : {
              x: (col - 15) * stepX,
              z: (row - 15) * stepZ,
              turn: rng() < 0.5 ? 1 : -1,
              palette: Math.floor(rng() * layouts),
            },
      )
    }
  return world
}
export const world = arrange()

/** Orthographic projection gives every plate the same screen footprint. Include
 * the shadow on the table and the top of the chimney in the conservative bounds. */
export function visible(f: Frame, width: number, height: number, single: boolean) {
  if (single) return [reference]
  const { pixels, right: r, up: u, eye, origin: o } = f
  const dx = width / (2 * pixels) + 8 * Math.abs(r[0]) + 6 * Math.abs(r[2])
  const dy = height / (2 * pixels) + 8 * Math.abs(u[0]) + 6 * Math.abs(u[2]) + 1.85 * u[1]
  const tiles = world.filter((p) => {
    const x = p.x - o[0],
      z = p.z - o[2]
    return Math.abs(x * r[0] + z * r[2]) <= dx && Math.abs(x * u[0] + z * u[2] + (1.38 - o[1]) * u[1]) <= dy
  })
  return tiles.sort((a, b) => (a.x - b.x) * eye[0] + (a.z - b.z) * eye[2])
}
