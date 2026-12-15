import { type Point } from '../math.ts'
import type { Paper } from './paper.ts'

export function house(p: Paper) {
  const x = -1.52,
    z = -0.94,
    w = 3.12,
    d = 2.16,
    h = 1.779,
    pitch = 0.84
  const ridge = h + (d / 2) * pitch
  const f = z + d / 2,
    back = z - d / 2,
    g = x + w / 2
  // One pentagonal cut for the entire house, one folded sheet for the roof.
  p.slab(
    'f8dfaf',
    'f8dfaf',
    [
      [g, 0, f],
      [g, 0, back],
      [g, h, back],
      [g, ridge, z],
      [g, h, f],
    ],
    w,
  )
  for (const s of [-1, 1]) {
    const roof: Point = [x, ridge - 0.65 * pitch + 0.053, z + s * 0.65]
    p.panel('d45838', roof, [0, -pitch * 1.3, 1.3 * s], [3.58 * s, 0, 0], 0.059, 'b0442f')
  }
  p.box('b35437', x - 1.024, 2.161, z - 0.245, 0.415, 1.012, 0.388)
  if (!p.detail) {
    for (const a of [-1, 1])
      p.panel('345e65', [x + a * 0.963, 0.937, f + 0.011], [0.607, 0, 0], [0, 0.725, 0])
    p.panel('30756b', [x, 0.662, f + 0.041], [0.654, 0, 0], [0, 1.324, 0])
    return
  }
  const pane = '34606a',
    trim = 'fff6df'
  for (const a of [-1, 1]) {
    const y = 0.937
    for (const s of [-1, 1]) {
      const pos = x + a * 0.963
      const depth = z + s * (d / 2 + 0.011)
      p.panel(trim, [pos, y, depth], [0.66, 0, 0], [0, 0.79, 0])
      p.panel(pane, [pos, y, depth + s * 0.006], [0.529, 0, 0], [0, 0.652, 0])
      if (p.detail === 2) p.panel(trim, [pos, y, depth + s * 0.012], [0.035, 0, 0], [0, 0.661, 0])
    }
    const side = x + a * (w / 2 + 0.013)
    p.panel(trim, [side, 1.104, z], [0, 0, 0.745], [0, 0.806, 0])
    p.panel(pane, [side + a * 0.006, 1.104, z], [0, 0, 0.611], [0, 0.679, 0])
    if (p.detail === 2) p.panel(trim, [side + a * 0.012, 1.104, z], [0, 0, 0.036], [0, 0.679, 0])
  }
  p.panel('30756b', [x, 0.662, f + 0.041], [0.654, 0, 0], [0, 1.324, 0], 0.045, '26594f', false)
  if (p.detail) p.panel('ffc554', [x + 0.204, 0.692, f + 0.052], [0.086, 0, 0], [0, 0.086, 0])
  p.box('e6bc89', x, 0.006, f + 0.157, 0.882, 0.099, 0.411)
}
