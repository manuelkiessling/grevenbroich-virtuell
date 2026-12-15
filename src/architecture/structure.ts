import type { Part } from './parts.ts'
import { cross, minus, mul, plus, unit, type Point } from '../math.ts'
import type { Plan } from '../world/rings.ts'

// Metres throughout. A surface has a base colour, an optional repeatable
// material and a local coordinate system for laying bricks / tiles to scale.
export const finishes = {
  historic: ['926c5b', 'brick'],
  wing: ['a27760', 'brick'],
  red: ['883d2a', 'brick'],
  arch: ['845c48', 'brick'],
  stone: ['beb7a6', 'stone'],
  plinth: ['877868', 'stone'],
  mortar: ['d2c1a8', 'stone'],
  lime: ['ddd6c2', 'stone'],
  slate: ['40474e', 'slate'],
  tile: ['7f432e', 'tile'],
  lead: ['636d70'],
  iron: ['252d31'],
  rail: ['384444'],
  oak: ['48342a'],
  door: ['57392a'],
  wine: ['762d29'],
  frame: ['d6d3bc'],
  glass: ['31404a', 'glass'],
  pane: ['364752', 'glass'],
  shutter: ['ad2927', 'wood'],
  white: ['f6f2e7', 'wood'],
  paving: ['a9a197', 'paving'],
  walk: ['987967', 'paving'],
  awning: ['294671'],
  bark: ['514637'],
  leaf: ['455d30', 'canopy'],
  linden: ['67753a', 'canopy'],
  beech: ['718834', 'canopy'],
  lawn: ['647744', 'grass'],
  hedge: ['48602d', 'grass'],
  gravel: ['8c8882', 'stone'],
} as const
export type Finish = keyof typeof finishes
export type Surface = { part?: Part; points: Point[]; finish: Finish; u: Point; v: Point; scale: number }
export const at = ([x, z]: Plan, y: number): Point => [x, y, z]
export const mid = (a: Plan, b: Plan): Plan => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
export const up: Point = [0, 1, 0]
export const xAxis: Point = [1, 0, 0]
export const zAxis: Point = [0, 0, 1]
export class Site {
  faces: Surface[] = []
  private active?: Part

  building(owner: string, draw: () => void) {
    this.group({ kind: 'wall', owner }, draw)
  }
  element(kind: Exclude<Part['kind'], 'wall'>, anchor: Point, draw: () => void, facing?: number) {
    this.group({ kind, owner: this.active?.owner ?? '', anchor, facing }, draw)
  }
  private group(part: Part, draw: () => void) {
    const previous = this.active
    this.active = part
    try {
      draw()
    } finally {
      this.active = previous
    }
  }
  patch(finish: Finish, points: Point[], u = xAxis, v = zAxis, scale = 1) {
    this.faces.push({ points, finish, u, v, scale, part: this.active })
  }
  // Polygonal section, including a cap. Used for pipes, rails and ridge seams.
  pipe(finish: Finish, a: Point, b: Point, r: number, sides = 6) {
    const t = unit(minus(b, a)),
      u = unit(cross(t, Math.abs(t[1]) > 0.9 ? xAxis : up)),
      v = cross(t, u)
    const ring = Array.from({ length: sides }, (_, i) => {
      const theta = (i * 2 * Math.PI) / sides
      return plus(mul(u, r * Math.cos(theta)), mul(v, r * Math.sin(theta)))
    })
    for (const [i, p] of ring.entries()) {
      const q = ring[(i + 1) % sides]
      this.patch(finish, [plus(a, p), plus(a, q), plus(b, q), plus(b, p)], u, t, 0.45)
    }
    this.patch(
      finish,
      ring.map((p) => plus(b, p)),
      u,
      v,
      0.45,
    )
  }
}
export type Opening = { x: number; y: number; w: number; h: number; depth: number }
export class Wall {
  site: Site
  start: Point
  u: Point
  normal: Point
  length: number
  holes: Opening[] = []
  constructor(site: Site, a: Plan, b: Plan) {
    this.site = site
    this.start = at(a, 0)
    const d = minus(at(b, 0), this.start)
    this.length = Math.hypot(...d)
    this.u = unit(d)
    this.normal = [this.u[2], 0, -this.u[0]]
  }
  p(x: number, y: number, d = 0): Point {
    return plus([this.start[0], y, this.start[2]], plus(mul(this.u, x), mul(this.normal, d)))
  }
  paint(finish: Finish, points: Point[], scale = 1) {
    this.site.patch(finish, points, this.u, up, scale)
  }
  panel(f: Finish, x: number, y: number, w: number, h: number, d = 0) {
    if (w < 0.0001 || h < 0.0001) return
    this.paint(f, [this.p(x, y, d), this.p(x + w, y, d), this.p(x + w, y + h, d), this.p(x, y + h, d)])
  }
  // Four reveal faces around an opening. Positive depth faces the viewer.
  sides(f: Finish, x: number, y: number, w: number, h: number, back: number, front: number) {
    for (const t of [x, x + w])
      this.site.patch(
        f,
        [this.p(t, y, back), this.p(t, y + h, back), this.p(t, y + h, front), this.p(t, y, front)],
        this.normal,
        up,
        0.72,
      )
    for (const t of [y, y + h])
      this.site.patch(
        f,
        [this.p(x, t, back), this.p(x + w, t, back), this.p(x + w, t, front), this.p(x, t, front)],
        this.u,
        this.normal,
        0.72,
      )
  }
  box(f: Finish, x: number, y: number, w: number, h: number, back: number, front: number) {
    this.panel(f, x, y, w, h, front)
    this.sides(f, x, y, w, h, back, front)
  }
  // Subtract openings by sweeping each horizontal band. The rear plane
  // stays open so the glass and return masonry have actual depth.
  build(f: Finish, height: number) {
    const cuts = [...new Set([0, height, ...this.holes.flatMap((o) => [o.y, o.y + o.h])])].sort(
      (a, b) => a - b,
    )
    for (const o of this.holes) {
      if (o.x < 0 || o.y < 0 || o.x + o.w > this.length || o.y + o.h > height + 0.0001)
        throw Error('Opening outside wall ' + JSON.stringify(o))
      this.sides(f, o.x, o.y, o.w, o.h, -o.depth, 0)
    }
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1],
        hi = cuts[i],
        sample = (lo + hi) / 2
      let x = 0
      for (const o of this.holes
        .filter((o) => o.y < sample && o.y + o.h > sample)
        .sort((a, b) => a.x - b.x)) {
        if (o.x < x - 0.00001) throw Error('Overlapping openings')
        this.panel(f, x, lo, o.x - x, hi - lo)
        x = o.x + o.w
      }
      this.panel(f, x, lo, this.length - x, hi - lo)
    }
  }
  gable(f: Finish, eave: number, peak: number) {
    this.paint(f, [this.p(0, eave), this.p(this.length, eave), this.p(this.length / 2, peak)])
  }
  drain(x: number, h: number) {
    const p = (y: number, d: number) => this.p(x, y, d)
    this.site.pipe('lead', p(0.08, 0.112), p(h - 0.54, 0.112), 0.066)
    this.site.pipe('lead', p(h - 0.54, 0.112), p(h - 0.22, 0.39), 0.068)
    for (let y = 0.4; y < h - 0.5; y += 2.6) this.site.pipe('iron', p(y, 0.112), p(y + 0.056, 0.112), 0.086)
  }
}
