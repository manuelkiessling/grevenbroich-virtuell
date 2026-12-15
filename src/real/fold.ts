import type { Range } from '../architecture/parts.ts'
import { clamp } from '../math.ts'
import type { Layer } from './render.ts'

export function ramp(x: number, lo = 0, hi = 1) {
  const u = clamp((x - lo) / (hi - lo), 0, 1)
  return u * u * (3 - 2 * u)
}

// Every volume supplies its own reference levels. Several roof panels may
// share one body. Chimneys must never be mistaken for a ridge.
function volume() {
  return {
    base: Infinity,
    eave: Infinity,
    top: -Infinity,
    minX: Infinity,
    maxX: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
    delay: 0,
    duration: 1,
    changed: false,
  }
}
export type Volume = ReturnType<typeof volume>
export function measure(layers: Layer[]) {
  const volumes = new Map<string, Volume>()
  for (const { vertices: v, ranges } of layers)
    for (const { part, start, end } of ranges ?? []) {
      if (!part?.owner) continue
      if (!volumes.has(part.owner)) volumes.set(part.owner, volume())
      const b = volumes.get(part.owner)!
      if (part.kind !== 'wall' && part.kind !== 'roof') continue
      if (part.kind === 'roof' && part.anchor) b.eave = Math.min(b.eave, part.anchor[1])
      for (let i = start * 5; i < end * 5; i += 5) {
        const x = v[i],
          y = v[i + 1],
          z = v[i + 2]
        b.base = Math.min(b.base, y)
        b.top = Math.max(b.top, y)
        b.minX = Math.min(b.minX, x)
        b.maxX = Math.max(b.maxX, x)
        b.minZ = Math.min(b.minZ, z)
        b.maxZ = Math.max(b.maxZ, z)
      }
    }
  for (const b of volumes.values()) {
    if (!Number.isFinite(b.top)) b.top = b.base = b.minX = b.maxX = b.minZ = b.maxZ = 0
    b.eave = clamp(b.eave, b.base, b.top)
  }
  return volumes
}

// Clip across a common horizontal hinge. New vertices carry *both* UV sets.
// All faces including the gables meet on the same fold line, independent of
// the triangle layout, footprint, ridge direction or number of roof pitches.
function split(poly: number[][], level: number) {
  const low: number[][] = [],
    high: number[][] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length]
    if (a[1] <= level) low.push(a)
    if (a[1] >= level) high.push(a)
    if ((a[1] - level) * (b[1] - level) < 0) {
      const t = (level - a[1]) / (b[1] - a[1])
      const p = a.map((x, j) => x + (b[j] - x) * t)
      p[1] = level
      low.push(p)
      high.push(p)
    }
  }
  return [low, high]
}

export function subset(layer: Layer, spans: Range[], volumes?: Map<string, Volume>): Layer {
  const v = layer.vertices,
    uv = layer.detail?.coords
  const vertices: number[] = [],
    coords: number[] = [],
    ranges: Range[] = []
  function append(i: number, end: number) {
    for (let j = i * 5; j < end * 5; j++) vertices.push(v[j])
    if (uv) for (let j = i * 2; j < end * 2; j++) coords.push(uv[j])
  }
  for (const { start, end, part } of spans) {
    const first = vertices.length / 5
    const b = part && volumes?.get(part.owner)
    if (
      !b ||
      (!b.changed && part?.kind !== 'roof') ||
      b.top - b.eave < 0.2 ||
      !(part?.kind === 'wall' || part?.kind === 'roof')
    )
      append(start, end)
    else
      for (let i = start; i < end; i += 3) {
        const a = v[i * 5 + 1],
          c = v[i * 5 + 6],
          d = v[i * 5 + 11]
        const hi = Math.max(a, c, d),
          lo = Math.min(a, c, d),
          mid = (b.eave + b.top) / 2
        if (hi <= b.eave || lo >= mid || (lo >= b.eave && hi <= mid)) {
          append(i, i + 3)
          continue
        }
        const triangle = [i, i + 1, i + 2].map((j) => [
          ...v.subarray(5 * j, 5 * j + 5),
          ...(uv ? uv.subarray(2 * j, 2 * j + 2) : []),
        ])
        let polys = [triangle]
        for (const h of [b.eave, mid])
          if (lo < h && h < hi)
            polys = polys.flatMap((p) =>
              p.some((q) => q[1] < h) && p.some((q) => q[1] > h) ? split(p, h) : [p],
            )
        for (const poly of polys)
          for (let k = 2; k < poly.length; k++)
            for (const [x, y, z, u, w, s, t] of [poly[0], poly[k - 1], poly[k]]) {
              vertices.push(x, y, z, u, w)
              if (uv) coords.push(s, t)
            }
      }
    ranges.push({ part, start: first, end: vertices.length / 5 })
  }
  return {
    ...layer,
    vertices: Float32Array.from(vertices),
    ranges,
    detail: layer.detail && { ...layer.detail, coords: Float32Array.from(coords) },
  }
}

// Preserve the baked occlusion, but adjust the directional component when
// a roof facet or shutter turns away from the sun. Both renderers use it.
function sun(v: Float32Array, i: number) {
  const ax = v[i + 5] - v[i],
    ay = v[i + 6] - v[i + 1],
    az = v[i + 7] - v[i + 2]
  const bx = v[i + 10] - v[i],
    by = v[i + 11] - v[i + 1],
    bz = v[i + 12] - v[i + 2]
  const x = ay * bz - az * by,
    y = az * bx - ax * bz,
    z = ax * by - ay * bx
  const length = Math.sqrt(x * x + y * y + z * z)
  return length > 1e-8 ? Math.abs(0.16 * x + 0.92 * y + z) / (1.37 * length) : 0
}
export function relight(rest: Float32Array, live: Float32Array, shading: Float32Array, span: Range) {
  for (let i = span.start; i < span.end; i += 3) {
    const light = 1 + 0.64 * (sun(live, i * 5) - sun(rest, i * 5))
    shading[i] = shading[i + 1] = shading[i + 2] = light
  }
}

const settle = (t: number) => t + 1.6 * t * t * (1 - t)
const width = (x: number, lo: number, hi: number) => clamp((x - lo) / Math.max(0.001, hi - lo), 0, 1)

// Evaluate from immutable rest coordinates. Playing backward is identical to
// sampling the same curve backward, including every local delay and rebound.
export function deform(
  out: Float32Array,
  rest: Float32Array,
  span: Range,
  b: Volume | undefined,
  progress: number,
) {
  const { kind, anchor, facing = 0 } = span.part!
  const [x0, y0, z0] = anchor ?? [0, 0, 0]
  const t = b?.changed ? clamp((progress - b.delay) / b.duration, 0, 1) : progress
  const begin = span.start * 5,
    end = span.end * 5
  if (t === 1) {
    out.set(rest.subarray(begin, end), begin)
    return
  }
  const wall = b?.changed ? -(b.eave - b.base + 0.35) * (1 - ramp(t, 0.025, 0.59)) : 0
  const e = b?.eave ?? 0,
    H = b ? b.top - e : 0
  const fold = ramp(t, 0.56, 0.91),
    pitch = 0.015 + 0.985 * settle(fold)
  const pleat = 1.18 * Math.sin(Math.PI * fold) ** 2
  const column = b ? width(x0 + z0 * 0.45, b.minX + b.minZ * 0.45, b.maxX + b.maxZ * 0.45) : 0.5
  const floor = b ? width(y0, b.base, e) : 0
  const windowStart = (b?.changed ? 0.38 : 0.47) + 0.095 * column + 0.092 * floor
  // Fittings high in a folding gable must never hang in mid-air.
  const loft = b?.changed && y0 > e
  const insert = settle(loft ? ramp(t, 0.765, 0.94) : ramp(t, windowStart, windowStart + 0.19))
  const swing = settle(loft ? ramp(t, 0.82, 1) : ramp(t, windowStart + 0.075, windowStart + 0.3))
  const seat = kind === 'roof' && !b?.changed ? ramp(t, 0.36, 0.56) : 1
  const door = settle(ramp(t, 0.54, 0.79))
  const emerge = settle(ramp(t, 0.825 + 0.046 * column, 1))
  const sprout = settle(ramp(t, kind === 'tree' ? 0.63 : 0.54, 0.96))
  const angle = kind === 'shutter' ? -facing * (1 - swing) * 1.8 : kind === 'door' ? (1 - door) * 1.33 : 0
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  const nx = Math.cos(facing),
    nz = Math.sin(facing)
  for (let i = begin; i < end; i += 5) {
    let x = rest[i],
      y = rest[i + 1],
      z = rest[i + 2]
    const dx = x - x0,
      dy = y - y0,
      dz = z - z0
    switch (kind) {
      case 'wall':
      case 'roof':
        if (b && (b.changed || kind === 'roof')) {
          // A new roof on an existing storey has no sinking wall to hide it.
          if (seat < 1) {
            x = x0 + dx * seat
            y = y0 + dy * seat
            z = z0 + dz * seat
          }
          if (H < 0.2 && kind === 'roof') {
            // A flat lid tips gently about its edge as it seats.
            const a = 0.18 * Math.sin(Math.PI * fold)
            z = b.minZ + (z - b.minZ) * Math.cos(a)
            y += (rest[i + 2] - b.minZ) * Math.sin(a)
          } else if (y > e) {
            const h = y - e
            y = e + h * pitch + Math.min(h, H - h) * pleat
          }
        }
        break
      case 'window':
        // Expand out of the reveal, with a small settling motion.
        x = x0 + dx * insert - nx * 0.23 * (1 - insert)
        y = y0 + dy * insert
        z = z0 + dz * insert - nz * 0.23 * (1 - insert)
        break
      case 'door': {
        // Pivot the entire portal about its threshold.
        const depth = dx * nx + dz * nz
        const reach = depth * (cos - 1) + dy * sin
        x = x0 + (dx + reach * nx) * door
        y = y0 + (dy * cos - depth * sin) * door
        z = z0 + (dz + reach * nz) * door
        break
      }
      case 'shutter':
        x = x0 + (dx * cos - dz * sin) * insert
        y = y0 + dy * insert
        z = z0 + (dz * cos + dx * sin) * insert
        break
      case 'chimney':
        x = x0 + dx * emerge
        z = z0 + dz * emerge
        y = y0 + dy * emerge - (1 - emerge) * (b?.changed ? H : 1)
        break
      case 'tree':
      case 'furniture':
        x = x0 + dx * sprout * sprout
        y = y0 + dy * sprout
        z = z0 + dz * sprout * sprout
        break
    }
    if (loft && (kind === 'window' || kind === 'shutter')) {
      const h = y0 - e
      y += h * (pitch - 1) + Math.min(h, H - h) * pleat
    }
    out[i] = x
    out[i + 1] = y + wall
    out[i + 2] = z
  }
}
