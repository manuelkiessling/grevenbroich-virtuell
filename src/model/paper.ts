import { cross, minus, mul, plus, unit, type Point } from '../math.ts'

/** One cut face, convex and planar. The orientation does not matter for a double-sided sheet. */
export interface Face {
  points: Point[]
  color: string
  twoSided: boolean
}
export type Detail = 0 | 1 | 2 // silhouette, medium, close

/** Construction tools used at build time only. */
export class Paper {
  faces: Face[] = []
  detail: Detail
  constructor(detail: Detail) {
    this.detail = detail
  }
  sheet(color: string, points: Point[], twoSided = true) {
    this.faces.push({ color, points, twoSided })
  }
  // Extrude a polygon in winding order toward its outer normal.
  slab(top: string, edge: string, points: Point[], thickness: number, underside = true) {
    const n = unit(cross(minus(points[1], points[0]), minus(points[2], points[0])))
    const bottom = points.map((a) => minus(a, mul(n, thickness)))
    this.sheet(top, points, false)
    if (underside) this.sheet(edge, [...bottom].reverse(), false)
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length
      this.sheet(edge, [points[j], points[i], bottom[i], bottom[j]], false)
    }
  }
  panel(color: string, center: Point, u: Point, v: Point, thickness = 0, edge = color, back = true) {
    const p = minus(center, mul(plus(u, v), 0.5))
    const points = [p, plus(p, u), plus(plus(p, u), v), plus(p, v)]
    if (thickness) this.slab(color, edge, points, thickness, back)
    else this.sheet(color, points)
  }
  box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    edge = color,
    base = false,
  ) {
    this.panel(color, [x, y + h, z], [w, 0, 0], [0, 0, -d], h, edge, base)
  }
}
