import type { Point } from '../math.ts'
/** Interleaved position, print UV, paper dye, grain UV. */
export const STRIDE = 10
export type Block = {
  start: number
  count: number
  x: number
  z: number
  dx: number
  dz: number
  small: boolean
}
export interface Batch {
  vertices: Float32Array
  light: HTMLImageElement
  blocks?: Block[]
  shadow?: boolean
}
export interface Frame {
  right: Point
  up: Point
  eye: Point
  origin: Point
  pixels: number
}
export interface Renderer {
  name: string
  render(batches: Batch[], frame: Frame, width: number, height: number): number
  dispose(): void
}

// Orthographic projection of the bounding prism. Merge adjacent ranges so
// that the overview can draw all large buildings in one call.
export function ranges(batch: Batch, f: Frame, w: number, h: number) {
  const spans: { start: number; count: number }[] = []
  if (!batch.blocks) return [{ start: 0, count: batch.vertices.length / STRIDE }]
  const { pixels: p, right: r, up: u, origin: o } = f
  const W = w / (2 * p),
    H = h / (2 * p)
  for (const b of batch.blocks) {
    if (b.small && p < 6) continue
    const x = b.x - o[0],
      z = b.z - o[2]
    if (Math.abs(x * r[0] + z * r[2]) > W + Math.abs(r[0]) * b.dx + Math.abs(r[2]) * b.dz) continue
    // Highest point in this extract is the church spire (57 m).
    if (
      Math.abs(x * u[0] + z * u[2] + (4 - o[1]) * u[1]) >
      H + Math.abs(u[0]) * b.dx + Math.abs(u[2]) * b.dz + 4 * u[1]
    )
      continue
    const last = spans.at(-1)
    if (last && last.start + last.count === b.start) last.count += b.count
    else spans.push({ start: b.start, count: b.count })
  }
  return spans
}
