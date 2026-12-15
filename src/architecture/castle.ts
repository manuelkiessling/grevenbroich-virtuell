import { courtyard } from './court.ts'
import { grounds } from './grounds.ts'
import { minus, plus, mul, unit, type Point } from '../math.ts'
import { rings, local, type Plan } from '../world/rings.ts'
import { lights, entrance, frieze } from './joinery.ts'
import { type Finish, Wall, Site, at, mid, up } from './structure.ts'

function roof(
  site: Site,
  [a, b, c, d]: Plan[],
  h: number,
  peak: number,
  finish: Finish = 'slate',
  lights = false,
) {
  const start = at(mid(a, d), peak),
    end = at(mid(b, c), peak),
    along = unit(minus(end, start))
  site.element('roof', at(a, h), () => {
    const bias = (q: Point, p: Point) => plus(q, mul(unit(minus(q, p)), 0.315))
    for (const [i, j] of [
      [a, b],
      [d, c],
    ]) {
      const l = bias(at(i, h), start),
        r = bias(at(j, h), end)
      const slope = unit(minus(start, l))
      // Two triangles follow a slightly tapered ridge. Real edge depth and gutter.
      site.patch(finish, [l, r, end], along, slope)
      site.patch(finish, [l, end, start], along, slope)
      if (lights && i === a) {
        for (const t of [0.22, 0.43, 0.65, 0.82]) {
          const center = plus(l, mul(minus(r, l), t))
          const corner = (x: number, y: number, h: number) =>
            plus(plus(plus(center, mul(slope, y)), mul(along, x)), mul(up, h))
          for (const [f, w, h] of [
            ['lead', 0.46, 0.1],
            ['frame', 0.39, 0.14],
            ['pane', 0.32, 0.19],
          ] as const) {
            const p = (x: number, y: number) => corner(x, 2.05 + y, h)
            site.patch(f, [p(-w, -w), p(w, -w), p(w, w), p(-w, w)], along, slope)
          }
        }
      }
      site.patch('oak', [l, r, minus(r, mul(up, 0.21)), minus(l, mul(up, 0.21))], along, up)
      site.pipe('lead', minus(l, mul(up, 0.12)), minus(r, mul(up, 0.12)), 0.11, 8)
    }
    site.pipe(finish === 'tile' ? 'red' : 'lead', start, end, 0.123, 8)
  })
  return [start, end]
}
function stack(site: Site, p: Point, r: number) {
  site.element('chimney', p, () => {
    const [x, y, z] = p
    const square: Plan[] = [
      [x - r, z - r],
      [x + r, z - r],
      [x + r, z + r],
      [x - r, z + r],
    ]
    for (let i = 0; i < 4; i++) {
      const wall = new Wall(site, square[i], square[(i + 1) % 4])
      wall.panel('historic', 0, y - 1.42, 2 * r, 2.38)
      wall.box('plinth', -0.055, y + 0.8, 2 * r + 0.11, 0.16, 0, 0.063)
    }
    site.patch(
      'iron',
      square.map((q) => at(q, y + 0.955)),
    )
  })
}
function gable(w: Wall, old: boolean) {
  const half = w.length / 2
  lights(w, half, 1.3, 1.84, 1.86, 'barred')
  for (const y of [5.12, 10.05]) lights(w, half, y, 1.79, 2.68, 'cross', !old)
  w.build('historic', 15)
  frieze(w, 13.66, 10)
  const l = half - 0.8,
    r = half + 0.8
  const atSill = half * (0.38 / 5.6),
    atHead = half * (2.45 / 5.6)
  // The loft light pierces the triangular gable itself.
  const span = (a: number, b: number, c: number, d: number, lo: number, hi: number) =>
    w.paint('historic', [w.p(a, lo), w.p(b, lo), w.p(c, hi), w.p(d, hi)])
  span(0, w.length, w.length - atSill, atSill, 15, 15.38)
  span(atSill, l, l, atHead, 15.38, 17.45)
  span(r, w.length - atSill, w.length - atHead, r, 15.38, 17.45)
  w.paint('historic', [w.p(atHead, 17.45), w.p(w.length - atHead, 17.45), w.p(half, 20.6)])
  w.sides('historic', l, 15.38, 1.6, 2.07, -0.34, 0)
  lights(w, half, 15.38, 1.6, 2.07, 'cross', !old)
  for (const x of [0, w.length]) w.site.pipe('arch', w.p(x, 15), w.p(half, 20.6), 0.155)
  w.box('arch', half - 0.45, 18.16, 0.9, 0.96, 0, 0.04)
  w.panel('plinth', half - 0.35, 18.23, 0.7, 0.82, 0.055)
}
function hall(site: Site, old: boolean) {
  const ring = rings.palas.map(local)
  const [a, b, c, d] = ring
  gable(new Wall(site, d, a), old)
  gable(new Wall(site, b, c), old)
  const outer = new Wall(site, c, d)
  for (const t of [0.098, 0.292, 0.49, 0.695, 0.9]) {
    const x = t * outer.length
    lights(outer, x, 1.24, 1.26, 1.64, 'barred')
    for (const y of [5.1, 10.03]) lights(outer, x, y, 1.82, 2.71, 'cross', !old)
  }
  outer.build('historic', 15)
  frieze(outer, 13.66, 29)
  outer.drain(0.41, 15)
  outer.drain(outer.length - 0.45, 15)
  const court = new Wall(site, a, b)
  for (const x of old ? [3, 8.35, 13.85, 19, 24.5, 30.1, 34.3] : [9.2, 13.53, 20.05, 25.89]) {
    for (const y of [5.1, 10.03]) lights(court, x, y, 1.82, 2.66, 'cross', !old)
    if (old) lights(court, x, 1.23, 1.25, 1.7, 'barred')
  }
  if (!old) courtyard(court)
  court.build('historic', 15)
  frieze(court, 13.66, 33)
  court.drain(old ? 0.28 : 7.01, 15)
  const [l, r] = roof(site, ring, 15, 20.6, 'slate', !old)
  for (const t of [0.032, 0.364, 0.721, 0.97]) stack(site, plus(l, mul(minus(r, l), t)), 0.37)
}
function tower(site: Site) {
  const points = rings.tower.map(local)
  const top = at(mid(points[0], points[2]), 18.1)
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % 4],
      wall = new Wall(site, a, b)
    if (i !== 3) {
      for (const y of [3.51, 8.68, 13.84]) {
        for (const x of i === 1 ? [wall.length / 2 - 0.65, wall.length / 2 + 0.65] : [wall.length * 0.39]) {
          if (i !== 1 || y > 10) lights(wall, x, y, 0.81, 1.04, 'small')
          else {
            wall.box('arch', x - 0.49, y - 0.09, 0.98, 1.22, 0, 0.09)
            wall.panel('wing', x - 0.405, y, 0.81, 1.04, 0.102)
          }
        }
      }
    }
    wall.build('historic', 16.5)
    wall.box('arch', 0, 16.17, wall.length, 0.29, 0, 0.12)
    const left = at(a, 16.5),
      right = at(b, 16.5)
    site.element('roof', left, () => {
      site.patch('slate', [left, right, top], wall.u, unit(minus(top, at(mid(a, b), 16.5))))
      site.pipe('lead', left, right, 0.106)
      site.pipe('lead', left, top, 0.048)
    })
  }
}
function wings(site: Site) {
  const [a, b, c, d, e, f] = rings.west.map(local)
  const street = new Wall(site, a, b),
    back = new Wall(site, b, c),
    courtyard = new Wall(site, d, e)
  for (const side of [street, back, courtyard]) {
    const n = side === street ? 5 : side === back ? 6 : 4
    for (let i = 0; i < n; i++) {
      const x = (side.length * (i + 1)) / (n + 1)
      if (side === street && i === 0) continue
      if (side === courtyard && i === 1) entrance(side, x, 1, 1.48, 2.38)
      else lights(side, x, 1.37, 1.19, 1.57, 'sash')
      lights(side, x, 5.25, 1.34, 1.56, 'sash')
    }
    const bays = n + 2
    for (let i = 0; i < bays; i++)
      lights(side, (side.length * (i + 1)) / (bays + 1), 8.43, 1.42, 2.61, 'sash')
    side.build('wing', 11.9)
    side.drain(0.26, 11.9)
    side.box('plinth', 0, 0, side.length, 0.42, 0, 0.045)
  }
  const end = new Wall(site, c, d)
  for (let i = 0; i < 3; i++) {
    const x = end.length / 2 + (i - 1) * 2.12
    for (const y of [1.32, 5.16]) lights(end, x, y, 1.36, 1.55, 'sash')
    if (i !== 0) lights(end, x, 8.94, 1.32, 2.26, 'sash')
  }
  end.build('wing', 11.9)
  end.gable('wing', 11.9, 14.2)
  end.drain(end.length - 0.24, 11.9)
  const foyer = new Wall(site, e, f)
  const w = foyer.length - 4
  foyer.holes.push({ x: 2, y: 0.02, w, h: 11.05, depth: 0.42 })
  foyer.build('historic', 11.9)
  foyer.panel('pane', 2, 0, w, 11.12, -0.42)
  for (let i = 0; i <= 6; i++) foyer.box('wine', 2 + (i * w) / 6 - 0.065, 0.02, 0.13, 11.19, -0.41, -0.11)
  for (const y of [0, 3.12, 6.8, 10.8]) foyer.box('wine', 2, y, w, 0.29, -0.39, -0.06)
  for (let i = 0; i < 3; i++)
    foyer.box('plinth', 1 - i * 0.17, 0.08 * i, foyer.length - 2 + i * 0.34, 0.08, 0, 1.7 - i * 0.4)
  roof(site, [a, b, e, f], 11.9, 14.2)
  new Wall(site, f, a).gable('wing', 11.9, 14.2)
  new Wall(site, b, e).gable('slate', 11.9, 14.2)
  roof(site, [b, c, d, e], 11.9, 14.2)
  const x = courtyard.length * 0.4
  for (let i = 0; i < 6; i++) courtyard.box('plinth', x - 1.32, i / 6, 2.64, 1 / 6, 0, 2.8 - i * 0.33)
  for (const side of [-1, 1]) {
    const offset = x + side * 1.25
    for (let i = 0; i < 4; i++)
      site.pipe(
        'iron',
        courtyard.p(offset, i * 0.33, 2.68 - i * 0.66),
        courtyard.p(offset, 0.96 + i * 0.33, 2.68 - i * 0.66),
        0.027,
      )
    site.pipe('iron', courtyard.p(offset, 0.96, 2.68), courtyard.p(offset, 1.95, 0.7), 0.042)
  }
}
function annex(site: Site) {
  const ring = rings.annex.map(local)
  for (const [i, a] of ring.entries()) {
    const wall = new Wall(site, a, ring[(i + 1) % 4])
    const n = i % 2 === 0 ? 5 : 2,
      span = wall.length / n
    for (let j = 0; j < n; j++) {
      const x = (j + 0.5) * span
      if (i === 0 && j === 2) entrance(wall, x, 0.05, 1.27, 2.75)
      else lights(wall, x, 1.3, 1.05, 1.22, 'oak')
      lights(wall, x, 4.52, 1.18, 1.64, 'oak')
    }
    wall.build('red', 7)
    // Render the lime infill only between the upper-storey openings.
    for (let j = 0; j < n; j++) {
      const x = (j + 0.5) * span
      wall.panel('lime', j * span, 3.45, span, 1.07, 0.009)
      wall.panel('lime', j * span, 6.16, span, 0.84, 0.009)
      for (const z of [x - span / 2, x + 0.59]) wall.panel('lime', z, 4.52, span * 0.5 - 0.59, 1.64, 0.009)
      for (const z of [j * span, x - 0.67, x + 0.59]) wall.box('oak', z, 3.44, 0.115, 3.55, 0, 0.092)
    }
    for (const y of [3.44, 4.36, 6.25, 6.84]) wall.box('oak', 0, y, wall.length, 0.155, 0, 0.093)
    if (i % 2) {
      wall.gable('lime', 7, 10)
      for (let j = 0; j <= 4; j++) {
        const t = (j + 1) / 6
        wall.box('oak', wall.length * t - 0.07, 7, 0.14, 6 * Math.min(t, 1 - t), 0, 0.072)
      }
      for (const x of [0, wall.length]) site.pipe('oak', wall.p(x, 7), wall.p(wall.length / 2, 10), 0.12)
    }
    if (i === 0) wall.drain(0.175, 7)
  }
  const [l, r] = roof(site, ring, 7, 10, 'tile')
  for (const t of [0.22, 0.52, 0.79]) stack(site, plus(l, mul(minus(r, l), t)), 0.28)
}
function terrace(site: Site) {
  const low = rings.terrace.map(local)
  for (const [i, a] of low.entries()) {
    const wall = new Wall(site, a, low[(i + 1) % 4])
    if (i === 2)
      for (let k = 0; k < 6; k++) lights(wall, (wall.length * (k + 0.5)) / 6, 0.29, 1.94, 2.57, 'sash')
    wall.build('historic', 3.2)
    wall.box('lead', 0, 3, wall.length, 0.22, 0, 0.092)
  }
  site.element('roof', at(low[0], 3.2), () =>
    site.patch(
      'gravel',
      low.map((q) => at(q, 3.2)),
    ),
  )
}
export function architecture(early = false) {
  const site = new Site()
  site.building('palas', () => hall(site, early))
  if (!early) {
    site.building('west', () => wings(site))
    site.building('tower', () => tower(site))
    site.building('annex', () => annex(site))
    site.building('terrace', () => terrace(site))
  }
  grounds(site, early)
  return site
}
