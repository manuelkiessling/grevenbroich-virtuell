/** Simplified LoD2 rings, in metres relative to E 331128, N 5662182.
 * Axes east and south. One set of ground control points for paper,
 * the survey cutout and the historical texture projections. */
export type Plan = [east: number, south: number]
export const rings: Record<'palas' | 'tower' | 'west' | 'annex' | 'terrace', Plan[]> = {
  palas: [
    [-31.5, 29.2],
    [-1.3, 8.3],
    [0.8, 19.9],
    [-25.3, 37.9],
  ],
  tower: [
    [-7.8, 12.85],
    [-10.4, 9.1],
    [-5.8, 5.9],
    [-3.2, 9.65],
  ],
  west: [
    [-31.5, 29.2],
    [-44.4, 13.9],
    [-29.7, -5],
    [-23, 0.3],
    [-34.1, 14.4],
    [-25.3, 24.9],
  ],
  annex: [
    [-1.6, 6.9],
    [12.3, -0.6],
    [15.3, 5],
    [-0.4, 13.5],
  ],
  terrace: [
    [-0.4, 13.5],
    [14.9, 5.2],
    [17.8, 10.5],
    [0.8, 19.9],
  ],
}
export const local = ([east, south]: Plan): Plan => [east + 11, south - 16]
