import { type Point } from '../math.ts'
import { Paper } from './paper.ts'

/** One strip and one disk. Bend the two halves around a single vertical crease. */
export function tree(p: Paper, x: number, z: number, r: number, angle: number, shade: string, fold: number) {
  const count = 9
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
