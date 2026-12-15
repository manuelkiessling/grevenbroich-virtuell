import { rings, local, type Plan } from '../world/rings.ts'
import type { Point } from '../math.ts'
import { imageFor, type PlaceDetails, type Moment } from '../domain/catalog.ts'
import { ground, photo, uv } from './assets.ts'
import type { Layer } from './render.ts'

const at = ([x, z]: Plan, h: number): Point => [x, h, z]
const mix = (a: Plan, b: Plan, t = 0.5): Plan => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
type Texture = { image: HTMLImageElement; w: number; h: number }
const source = (image: HTMLImageElement, w: number, h: number): Texture => ({ image, w, h })
type Surface = [Plan, Plan, Plan, Plan]

/** Corners are control points in the cited photographs. Intersect their
 * diagonals to recover the projective weights. Evaluate this map over a
 * small grid on each wall so arbitrary viewpoints keep the window spacing. */
function projector([a, b, c, d]: Surface) {
  const x = b[0] - c[0],
    y = b[1] - c[1],
    u = d[0] - c[0],
    v = d[1] - c[1]
  const e = a[0] - b[0] + c[0] - d[0],
    f = a[1] - b[1] + c[1] - d[1]
  const det = x * v - u * y
  const g = (v * e - u * f) / det,
    k = (x * f - y * e) / det
  return (s: number, t: number): Plan => {
    const project = (j: number) =>
      (a[j] * (1 - s - t) + b[j] * s * (1 + g) + d[j] * t * (1 + k)) / (1 + s * g + t * k)
    return [project(0), project(1)]
  }
}

/** Contact shading is only applied in the reconstruction. A separate
 * in-memory texture preserves the unaltered image in the photo comparison. */
const shaded = new WeakMap<HTMLImageElement, HTMLCanvasElement>()
function courtyard(tile: HTMLImageElement, early: boolean) {
  const cached = shaded.get(tile)
  if (cached) return cached
  const buffer = document.createElement('canvas')
  const w = (buffer.width = tile.naturalWidth),
    h = (buffer.height = tile.naturalHeight)
  const ctx = buffer.getContext('2d')!
  ctx.drawImage(tile, 0, 0)
  const path = new Path2D()
  for (const ring of early ? [rings.palas] : Object.values(rings)) {
    for (const [i, p] of ring.entries()) {
      const [u, v] = uv(...local(p))
      if (i) path.lineTo(u * w, v * h)
      else path.moveTo(u * w, v * h)
    }
    path.closePath()
  }
  ctx.fillStyle = '#18202a'
  ctx.shadowColor = '#08142499'
  ctx.shadowBlur = 12
  ctx.shadowOffsetX = 4
  ctx.shadowOffsetY = -4
  ctx.fill(path)
  ctx.shadowBlur = 3
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
  ctx.fill(path)
  shaded.set(tile, buffer)
  return buffer
}

export async function reconstruct(
  place: PlaceDetails,
  moment: Extract<Moment, { kind: 'reconstruction' }>,
): Promise<Layer[]> {
  const early = moment.footprint === 'palas'
  const load = (id: string) => photo(imageFor(place, id))
  const [tile, view] = await Promise.all([load(moment.aerial), load(moment.south)])
  const south = early ? source(view, 510, 717) : source(view, 492, 740)
  const layers: Layer[] = []
  let owner = 'palas'
  function add(layer: Layer, anchor?: Point) {
    layer.ranges = [
      { part: { owner, kind: anchor ? 'roof' : 'wall', anchor }, start: 0, end: layer.vertices.length / 5 },
    ]
    layers.push(layer)
  }
  function face(tex: Texture, points: Point[], coords: Plan[], light = 1, anchor?: Point) {
    const data: number[] = []
    for (let i = 2; i < points.length; i++)
      for (const j of [0, i - 1, i]) data.push(...points[j], coords[j][0] / tex.w, coords[j][1] / tex.h)
    add({ vertices: new Float32Array(data), image: tex.image, light }, anchor)
  }
  function wall(a: Plan, b: Plan, height: number, tex: Texture, corners: Surface, light = 1) {
    const sample = projector(corners)
    const data: number[] = []
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 5; j++) {
        const put = (x: number, y: number) => {
          const s = x / 12,
            t = y / 5
          const [u, v] = sample(s, t)
          data.push(...at(mix(a, b, s), height * (1 - t)), u / tex.w, v / tex.h)
        }
        put(i, j)
        put(i + 1, j)
        put(i + 1, j + 1)
        put(i + 1, j + 1)
        put(i, j + 1)
        put(i, j)
      }
    add({ vertices: new Float32Array(data), image: tex.image, light })
  }
  function roof(points: Point[], light: number) {
    face(
      source(tile, 1, 1),
      points,
      points.map(([x, , z]) => uv(x, z) as Plan),
      light * (moment.aerial === 'dop-2007' ? 0.63 : 0.9),
      points[0],
    )
  }
  const main = rings.palas.map(local)
  const [a, b, c, d] = main
  const ridge = mix(a, d),
    end = mix(b, c)
  // Two photographic records of the same exposed gable and adjoining wall.
  const gable: Surface = early
    ? [
        [95, 194],
        [284, 185],
        [310, 570],
        [70, 575],
      ]
    : [
        [46, 184],
        [286, 146],
        [293, 626],
        [28, 620],
      ]
  wall(a, d, 15, south, gable)
  face(south, [at(a, 15), at(d, 15), at(ridge, 20.6)], [gable[0], gable[1], early ? [210, 72] : [186, 20]])
  wall(
    d,
    c,
    15,
    south,
    early
      ? [
          [285, 190],
          [396, 260],
          [422, 511],
          [310, 570],
        ]
      : [
          [296, 174],
          [401, 286],
          [414, 564],
          [293, 618],
        ],
    early ? 0.97 : 0.88,
  )
  roof([at(a, 15), at(b, 15), at(end, 20.6), at(ridge, 20.6)], 0.76)
  roof([at(d, 15), at(c, 15), at(end, 20.6), at(ridge, 20.6)], 1.08)
  wall(c, b, 15, south, gable, 0.82)
  face(
    south,
    [at(c, 15), at(b, 15), at(end, 20.6)],
    [gable[0], gable[1], early ? [210, 72] : [186, 20]],
    0.83,
  )
  if (early) {
    // No reliable reverse view survives in this set. Use the same brickwork
    // and window bays as an approximation. Do not copy the post-war wings.
    for (let i = 0; i < 3; i++) wall(mix(b, a, i / 3), mix(b, a, (i + 1) / 3), 15, south, gable, 0.83)
  } else {
    const additions = moment.additions!
    const legacy = additions.annex === 'annex06'
    const [courtPic, westPic, annexPic, towerPic] = await Promise.all(
      [additions.court, additions.west, additions.annex, additions.tower].map(load),
    )
    const court = source(courtPic, 600, 464),
      west = source(westPic, 600, 413),
      tower = source(towerPic, 760, 480)
    const [s, t, u, v] = rings.tower.map(local)
    wall(
      s,
      a,
      15,
      court,
      [
        [48, 24],
        [551, 171],
        [528, 427],
        [31, 455],
      ],
      1.18,
    )
    wall(b, v, 15, court, [
      [327, 115],
      [389, 132],
      [387, 427],
      [325, 427],
    ])
    owner = 'tower'
    for (const [l, r] of [
      [s, t],
      [t, u],
      [u, v],
    ]) {
      wall(
        l,
        r,
        16.5,
        tower,
        [
          [119, 107],
          [212, 126],
          [217, 380],
          [118, 386],
        ],
        l === t ? 1.12 : 0.9,
      )
    }
    for (const [i, l] of [s, t, u, v].entries()) {
      roof([at(l, 16.5), at([t, u, v, s][i], 16.5), at(mix(s, u), 18.1)], 1)
    }
    function wing([l, r, k, m]: Plan[], h: number, peak: number) {
      const one = at(mix(l, m), peak),
        two = at(mix(r, k), peak)
      roof([at(l, h), at(r, h), two, one], 0.9)
      roof([at(m, h), at(k, h), two, one], 1.05)
      for (const [start, finish, top] of [
        [l, m, one],
        [k, r, two],
      ] as const)
        face(
          tower,
          [at(start, h), at(finish, h), top],
          [
            [494, 172],
            [651, 172],
            [566, 110],
          ],
          1.06,
        )
    }
    owner = 'west'
    const [i, j, k, l, m, n] = rings.west.map(local)
    wing([i, j, m, n], 11.9, 14.2)
    wing([j, k, l, m], 11.9, 14.2)
    const rows: Surface = [
      [190, 189],
      [423, 98],
      [424, 364],
      [190, 343],
    ]
    wall(m, l, 11.9, west, rows, 1.1)
    wall(j, i, 11.9, west, rows, 0.88)
    wall(k, j, 11.9, west, rows, 0.85)
    wall(
      l,
      k,
      11.9,
      tower,
      [
        [479, 169],
        [668, 169],
        [680, 384],
        [483, 384],
      ],
      1.2,
    )
    wall(
      n,
      m,
      11.9,
      west,
      [
        [0, 168],
        [185, 186],
        [183, 343],
        [0, 347],
      ],
      1.3,
    )
    owner = 'annex'
    const [e, f, g, h] = rings.annex.map(local)
    wing([e, f, g, h], 7, 10)
    const annex = legacy ? source(annexPic, 550, 365) : source(annexPic, 600, 399)
    const panels: Surface = legacy
      ? [
          [108, 203],
          [355, 225],
          [353, 334],
          [104, 350],
        ]
      : [
          [92, 196],
          [415, 126],
          [421, 386],
          [85, 362],
        ]
    wall(f, e, 7, annex, panels, 1.17)
    wall(g, f, 7, annex, panels, 0.96)
    wall(h, g, 7, annex, panels, 1.1)
    owner = 'terrace'
    const terrace = rings.terrace.map(local)
    roof(
      terrace.map((q) => at(q, 3.2)),
      1,
    )
    for (const [idx, p] of terrace.entries())
      wall(p, terrace[(idx + 1) % 4], 3.2, west, [
        [204, 260],
        [418, 245],
        [421, 354],
        [201, 336],
      ])
  }
  layers.push({ ...ground(tile, -0.04), surface: courtyard(tile, early) })
  return layers
}
