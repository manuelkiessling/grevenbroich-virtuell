import { cross, dot, minus, mul, plus, unit, type Point } from '../src/math.ts'
import type { Face } from '../src/model/paper.ts'
import { STRIDE } from '../src/render/format.ts'

type Cut = Face & {
  x: number
  y: number
  w: number
  h: number
  u: Point
  v: Point
  normal: Point
  origin: Point
  scale: number
}
function cut<T extends Face>(face: T, density: number): Cut & T {
  const [a, b, c] = face.points
  const normal = unit(cross(minus(b, a), minus(c, a)))
  const u = unit(minus(b, a)),
    v = cross(normal, u)
  const bounds = (dir: Point) => {
    const coords = face.points.map((q) => dot(minus(q, a), dir))
    return [Math.min(...coords), Math.max(...coords)]
  }
  const [l, r] = bounds(u),
    [lo, hi] = bounds(v)
  const scale = face.color === 'floor' ? density * 0.53 : density
  const origin = plus(a, plus(mul(u, l), mul(v, lo)))
  const w = Math.ceil((r - l) * scale) + 2,
    h = Math.ceil((hi - lo) * scale) + 2
  if (!Number.isFinite(w + h)) throw Error('Degenerate face ' + JSON.stringify(face))
  return { ...face, normal, origin, u, v, w, h, x: 0, y: 0, scale }
}

export function pack<T extends Face>(faces: T[], density: number | ((f: T) => number), width: number) {
  const cuts = faces
    .map((f) => cut(f, typeof density === 'function' ? density(f) : density))
    .sort((a, b) => b.h - a.h)
  let x = 0,
    y = 0,
    height = 0
  for (const cut of cuts) {
    if (cut.w > width) throw Error('Lightmap too narrow')
    if (x + cut.w > width) {
      y = height
      x = 0
    }
    cut.x = x
    cut.y = y
    height = Math.max(height, y + cut.h)
    x += cut.w
  }
  // Draw floor after the models so most covered pixels fail the depth test early.
  cuts.sort((a, b) => +(a.color === 'floor') - +(b.color === 'floor'))
  return { cuts, width, height }
}

export type Atlas = ReturnType<typeof pack>
export function geometry({ cuts, width, height }: Atlas) {
  const vertices = new Float32Array(cuts.reduce((n, f) => n + 3 * (f.points.length - 2) * STRIDE, 0))
  let j = 0
  for (const f of cuts) {
    const color =
      f.color === 'floor' ? [0, 0, 0] : [0, 2, 4].map((i) => parseInt(f.color.slice(i, i + 2), 16) / 255)
    for (let i = 2; i < f.points.length; i++) {
      for (const q of [f.points[0], f.points[i - 1], f.points[i]]) {
        const rel = minus(q, f.origin)
        const u = dot(rel, f.u),
          v = dot(rel, f.v)
        vertices.set(
          [
            ...q,
            (f.x + 1 + u * f.scale) / width,
            (f.y + 1 + v * f.scale) / height,
            ...color,
            u * 0.56 + f.x * 0.022,
            v * 0.56 + f.y * 0.016,
          ],
          j,
        )
        j += STRIDE
      }
    }
  }
  return vertices
}
