import { type Point } from '../math.ts'
import { house } from './house.ts'
import { bridge, boat, landscape } from './river.ts'
import { Paper, type Detail } from './paper.ts'

/** One strip and one disk. Bend the two halves around a single vertical crease. */
export function tree(p: Paper, x: number, z: number, r: number, angle: number, shade: string, fold: number) {
  const count = [3, 6, 9][p.detail]
  const point = (u: number, v: number, depth = 0): Point => [
    x + r * (u * Math.cos(angle) + depth * Math.sin(angle)),
    r * v,
    z + r * (depth * Math.cos(angle) - u * Math.sin(angle)),
  ]
  p.sheet('815033', [point(-0.105, 0), point(0.105, 0), point(0.105, 1.019), point(-0.105, 1.019)])
  for (const s of [-1, 1]) {
    const half: Point[] = []
    for (let i = 0; i <= count; i++) {
      const a = (i / count) * Math.PI
      half.push(point(s * Math.sin(a), 1.85 + Math.cos(a), 0.024 - Math.sin(a) * fold))
    }
    p.sheet(shade, half)
  }
}

export function buildModel(detail: Detail) {
  const p = new Paper(detail)
  landscape(p)
  house(p)
  bridge(p)
  boat(p)
  tree(p, -4.04, -0.54, 0.871, 0.25, '8fae49', 0.157)
  tree(p, -0.079, -2.62, 0.99, 0.85, '357f62', 0.103)
  tree(p, 0.709, -1.269, 0.699, 0.07, 'eaaa39', 0.165)
  tree(p, 4.087, -2.286, 0.89, 0.41, '659740', 0.125)
  tree(p, 4.232, 2.806, 0.671, 0.889, '9ab950', 0.156)
  tree(p, -3.734, 2.576, 0.647, 0.61, 'e99736', 0.072)
  return p.faces
}
