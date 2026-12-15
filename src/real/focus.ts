import { type Point, clamp } from '../math.ts'
import { camera, type Layer, type Orbit } from './render.ts'

/** Find the nearest surface under the pointer with the same perspective as
 * the renderer. The camera pivots around the masonry behind foreground leaves. */
export function focus(
  layers: Pick<Layer, 'vertices' | 'detail'>[],
  pose: Orbit,
  w: number,
  h: number,
  px: number,
  py: number,
): Orbit | undefined {
  const { x, y, z } = camera(pose, w, h)
  let nearest = Infinity
  let center: Point | undefined
  const p = new Float64Array(9)
  for (const layer of layers) {
    if (layer.detail?.material === 'canopy') continue
    const v = layer.vertices
    for (let i = 0; i < v.length; i += 15) {
      let visible = true
      for (let j = 0; j < 3; j++) {
        const start = i + j * 5
        const a = v[start],
          b = v[start + 1],
          c = v[start + 2]
        const d = z[0] * a + z[1] * b + z[2] * c + z[3]
        if (d < 1) {
          visible = false
          break
        }
        // Store the undivided camera coordinates relative to the pointer.
        p[j * 3] = x[0] * a + x[1] * b + x[2] * c + x[3] - (px - w / 2) * d
        p[j * 3 + 1] = y[0] * a + y[1] * b + y[2] * c + y[3] - (py - h / 2) * d
        p[j * 3 + 2] = d
      }
      if (!visible) continue
      const a = p[3] * p[7] - p[4] * p[6],
        b = p[6] * p[1] - p[7] * p[0],
        c = p[0] * p[4] - p[1] * p[3]
      const sum = a + b + c
      if (Math.abs(sum) < 1e-8 || a * sum < 0 || b * sum < 0 || c * sum < 0) continue
      const d = (a * p[2] + b * p[5] + c * p[8]) / sum
      if (d >= nearest) continue
      nearest = d
      const coord = (axis: number) => (a * v[i + axis] + b * v[i + 5 + axis] + c * v[i + 10 + axis]) / sum
      center = [coord(0), coord(1), coord(2)]
    }
  }
  if (!center || Math.abs(center[0]) > 37 || Math.abs(center[2]) > 31) return
  return { ...pose, center, zoom: clamp(pose.zoom * 2.15, 2.4, 5.2) }
}
