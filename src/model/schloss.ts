import { type Point, minus, unit, plus, mul } from '../math.ts'
import { schloss, toModel } from '../world/plate.ts'
import { rings, type Plan } from '../world/rings.ts'
import { Paper } from './paper.ts'
import { tree } from './scene.ts'

// Hand-reduced CityGML ground rings and ridge lines. Metres east and south
// of E 331128, N 5662182, heights over a common courtyard datum (+51 m).

const scale = schloss.unitsPerMetre
export function point([e, s]: Plan, h = 0): Point {
  const [x, , z] = toModel(schloss, 331128 + e, 5662182 - s, scale)
  return [x, h * scale, z]
}

const brick = 'c56847',
  slate = '466072',
  edge = '304756',
  ivory = 'fff0cc',
  glass = '274659'
function wall(p: Paper, a: Plan, b: Plan, h: number, color: string) {
  p.sheet(color, [point(a), point(b), point(b, h), point(a, h)])
}

// The façade is a stack of coloured paper cut-outs in local wall coordinates.
// The winding of the ground ring puts the outside on the right in plan view.
function facade(p: Paper, a: Plan, b: Plan) {
  const u = unit(minus(point(b), point(a)))
  const out: Point = [u[2], 0, -u[0]]
  const mid = mul(plus(point(a), point(b)), 0.5)
  function at(x: number, y: number, d: number): Point {
    const t = plus(mid, plus(mul(u, x * scale), mul(out, d * scale)))
    return [t[0], y * scale, t[2]]
  }
  function strip(color: string, x: number, y: number, w: number, h: number, depth = 0.065) {
    p.panel(color, at(x, y, depth), mul(u, w * scale), [0, h * scale, 0])
  }
  function window(x: number, y: number, w = 1.46, h = 1.85, shutters = false) {
    strip(ivory, x, y, w + 0.31, h + 0.32, 0.1)
    strip(glass, x, y, w, h, 0.17)
    if (!shutters) return
    strip(ivory, x, y, 0.105, h, 0.2)
    strip(ivory, x, y + h * 0.12, w, 0.105, 0.2)
    // The white triangles are cut from the same sheet as the red shutters.
    for (const sign of [-1, 1]) {
      const cx = x + (w * 0.5 + 0.56) * sign,
        cy = y - h * 0.17
      strip('c82e27', cx, cy, 0.82, h * 0.67, 0.12)
      for (const sy of [-1, 1]) {
        const top = cy + sy * h * 0.335
        p.sheet('fff9e9', [at(cx - 0.41, top, 0.16), at(cx + 0.41, top, 0.16), at(cx, cy, 0.16)])
      }
    }
  }
  return { strip, window }
}

function midpoint(a: Plan, b: Plan): Plan {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

// Each roof plane is folded along the measured ridge. The footprint can
// taper, so split the two sides into triangles instead of forcing a box.
function pitched(p: Paper, [a, b, c, d]: Plan[], h: number, peak: number, color: string, roof: string) {
  const l = midpoint(a, d),
    r = midpoint(b, c)
  for (const [u, v] of [
    [a, b],
    [b, c],
    [c, d],
    [d, a],
  ])
    wall(p, u, v, h, color)
  for (const [u, v, ridge] of [
    [a, d, l],
    [b, c, r],
  ] as const)
    p.sheet(color, [point(u, h), point(v, h), point(ridge, peak)])
  for (const [u, v] of [
    [a, b],
    [d, c],
  ]) {
    const left = point(l, peak),
      right = point(r, peak)
    const spread = (q: Point, top: Point) => plus(q, mul(minus(q, top), 0.064))
    const x = spread(point(u, h), left),
      y = spread(point(v, h), right)
    p.sheet(roof, [left, right, y])
    p.sheet(roof, [left, y, x])
    const below = (q: Point) => minus(q, [0, 0.034, 0])
    p.sheet(edge, [x, y, below(y), below(x)])
  }
}

function palas(p: Paper) {
  // DENW32AL0000rrif. Straighten the bevel at the SW corner into a fold.
  const [a, b, c, d] = rings.palas
  pitched(p, [a, b, c, d], 15, 20.6, brick, slate)
  const gable = facade(p, d, a)
  gable.window(0, 2.4, 1.65, 1.9)
  for (const y of [6.9, 11.8, 16.9]) gable.window(0, y, 1.65, y > 15 ? 1.95 : 2.72, true)
  const front = facade(p, c, d),
    court = facade(p, a, b)
  for (const f of [front, court, gable]) {
    const n = f === gable ? 5 : 15
    f.strip('a64f34', 0, 14.18, n * 2, 0.24)
    for (let i = 1 - n; i < n; i += 2) f.strip('a64f34', i, 13.89, 0.38, 0.53)
  }
  for (const x of [-12, -6, 0, 6, 12]) {
    for (const y of [6.9, 11.8]) front.window(x, y, 1.72, 2.64, true)
    front.window(x, 2.1, 1.25, 1.45)
  }
  for (const x of [-8, -3.3, 1.4, 6.1]) {
    for (const y of [6.9, 11.8]) court.window(x, y, 1.7, 2.6, true)
    if (x === 6.1) court.strip('4a382c', x, 1.75, 2.9, 3.5)
    else court.window(x, 2.1, 1.2, 1.45)
  }
  for (const q of [midpoint(a, d), midpoint(b, c)]) {
    const [x, , z] = point(q)
    p.box('a6573f', x, 19.4 * scale, z, 0.145, 0.27, 0.15)
    p.box(edge, x, 19.4 * scale + 0.27, z, 0.175, 0.038, 0.18)
  }
  // Square stair tower with a low tent roof.
  const tower = rings.tower
  const tip = point([-6.8, 9.4], 18.1)
  for (const [i, t] of tower.entries()) {
    const next = tower[(i + 1) % tower.length]
    wall(p, t, next, 16.5, 'b65c42')
    p.sheet('526879', [point(t, 16.5), point(next, 16.5), tip])
    if (i === 1)
      for (const y of [4, 9, 14.2])
        for (const x of [-0.65, 0.65]) facade(p, t, next).strip('734434', x, y, 0.85, 1.38)
  }
}

function wings(p: Paper) {
  // DENW32AL0000rrid. Both sections share the mitred corner at the elbow.
  const [a, b, c, d, e, f] = rings.west
  pitched(p, [a, b, e, f], 11.9, 14.2, 'd18a61', '537078')
  pitched(p, [b, c, d, e], 11.9, 14.2, 'd18a61', '537078')
  for (const [u, v, n] of [
    [a, b, 4],
    [b, c, 5],
    [d, e, 3],
    [e, f, 3],
    [c, d, 2],
  ] as const) {
    const side = facade(p, u, v)
    for (let j = 0; j < n; j++)
      for (const y of [2.4, 6.1, 9.75]) side.window((j - (n - 1) / 2) * 3.65, y, 1.48, 1.56)
  }
  // Half-timbered annex DENW32AL0000rrig and the low terrace rriB.
  const [m, n, o, q] = rings.annex
  pitched(p, [m, n, o, q], 7, 10, 'bf6745', 'ce5936')
  const wood = '573c33'
  for (const [u, v, len, count] of [
    [m, n, 15.8, 5],
    [n, o, 6.35, 2],
    [o, q, 17.8, 5],
  ] as const) {
    const side = facade(p, u, v)
    side.strip('ffedcb', 0, 5.27, len, 3.46, 0.035)
    for (const y of [3.65, 4.35, 6.7]) side.strip(wood, 0, y, len, 0.21)
    for (let i = 0; i <= count; i++) side.strip(wood, (i / count - 0.5) * (len - 0.28), 5.27, 0.23, 3.45)
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count - 0.5) * len
      side.window(x, 5.54, 1.32, 1.48)
      if (i === 2) side.strip(wood, x, 1.44, 1.4, 2.88)
      else side.window(x, 1.91, 1.15, 1.03)
    }
  }
  const low = rings.terrace
  for (const [i, t] of low.entries()) wall(p, t, low[(i + 1) % 4], 3.2, 'ce8663')
  p.sheet(
    'ad927a',
    low.map((t) => point(t, 3.2)),
  )
}

export function buildSchloss() {
  const p = new Paper(2)
  p.box('a8bf61', 0, -0.441, 0, 10, 0.34, 7.2, 'c29460')
  p.box('b4c963', 0, -0.101, 0, 10, 0.101, 7.2, '9eb04d')
  function patch(tone: string, y: number, corners: Plan[]) {
    p.sheet(
      tone,
      corners.map((c) => point(c, y)),
    )
  }
  patch('efcf9e', 0.045, [
    [-49, 13],
    [-20, -12.8],
    [29, -12.8],
    [29, 2],
    [-29, 33],
  ])
  patch('d59867', 0.052, [
    [-25, 37.5],
    [23, 7],
    [28, 13],
    [-20, 44.8],
  ])
  patch('e3b27e', 0.07, [
    [-21, 39],
    [-2, 26],
    [10, 44.8],
    [-17, 44.8],
  ])
  patch('edca94', 0.065, [
    [-51, 38],
    [-30, 33],
    [-26, 37],
    [-51, 43],
  ])
  palas(p)
  wings(p)
  for (const [x, z, r, angle, tone] of [
    [-43, 28, 4.4, -0.14, '739940'],
    [-47, 3, 3.8, -1, 'df9031'],
    [-37, -7, 4.6, -0.32, '4d9360'],
    [-18, -8, 3.45, -0.66, 'aec74a'],
    [-3, -7, 4.2, -0.26, '669a40'],
    [17, -7, 3.65, -0.95, 'e8a437'],
    [24, 19, 4.1, -0.28, '548762'],
    [14, 27, 3.9, -0.51, '8fb744'],
    [17, 40, 4, -0.36, 'cca53d'],
  ] as const) {
    const [u, , v] = point([x, z])
    tree(p, u, v, r * scale, angle, tone, 0.14)
  }
  return p.faces
}
