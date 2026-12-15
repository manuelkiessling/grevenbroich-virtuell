import type { Part, Range } from '../architecture/parts.ts'
import type { Layer } from './render.ts'
import { deform, measure, ramp, subset, relight } from './fold.ts'

// Architectural shells correspond by persistent owner. Repeated features
// correspond by their local fixture position, even across a remeshed façade.
function key(p: Part) {
  const at = p.kind === 'wall' ? '' : p.anchor?.map((x) => Math.round(x * 100)).join(',')
  return p.owner + '/' + p.kind + '/' + at
}
function inventory(layers: Layer[]) {
  const keys = new Set<string>()
  for (const l of layers) for (const { part } of l.ranges ?? []) if (part) keys.add(key(part))
  return { keys, volumes: measure(layers) }
}

export function morph(before: Layer[], after: Layer[], lightingOnly = false) {
  const a = inventory(before),
    b = inventory(after)
  const incoming = [...b.volumes].filter(([key]) => !a.volumes.has(key))
  const replacing = [...a.volumes].some(
    ([key, u]) =>
      !b.volumes.has(key) &&
      incoming.some(([, v]) => u.minX < v.maxX && u.maxX > v.minX && u.minZ < v.maxZ && u.maxZ > v.minZ),
  )
  const layers: Layer[] = []
  const moves: ((p: number) => void)[] = []
  function prepare(input: Layer[], side: -1 | 1) {
    const { volumes } = side === -1 ? a : b,
      other = side === -1 ? b : a
    const changes = [...volumes].filter(([id]) => !other.volumes.has(id))
    // A short wave runs across new volumes, regardless of modelling or
    // material order. For a single volume there is no waiting at either end.
    changes.sort(([, l], [, r]) => l.minX + l.maxX - r.minX - r.maxX || l.minZ - r.minZ)
    changes.forEach(([, v], i) => {
      v.changed = true
      v.duration = changes.length === 1 ? 1 : 0.82
      v.delay = changes.length === 1 ? 0 : (0.18 * i) / (changes.length - 1)
    })
    for (const layer of input) {
      const fixed: Range[] = [],
        moving: Range[] = []
      for (const range of layer.ranges ?? []) {
        const part = range.part
        if (part && !other.keys.has(key(part))) moving.push(range)
        else fixed.push(range)
      }
      if (!moving.length) {
        layers.push({ ...layer, side })
        continue
      }
      if (fixed.length) layers.push({ ...subset(layer, fixed), side })
      const rest = subset(layer, moving, volumes)
      const turns = (r: Range) =>
        r.part?.kind === 'roof' || r.part?.kind === 'shutter' || r.part?.kind === 'door'
      const shading = moving.some(turns) ? new Float32Array(rest.vertices.length / 5).fill(1) : undefined
      const live = { ...rest, vertices: rest.vertices.slice(), dynamic: true, shading }
      layers.push(live)
      moves.push((t) => {
        const progress = side === -1 ? 1 - t : t
        for (const span of rest.ranges!) {
          const body = volumes.get(span.part!.owner)
          // When two different buildings occupy the same plot, clear the site first.
          const phase = replacing && body?.changed ? Math.max(0, 2 * progress - 1) : progress
          deform(live.vertices, rest.vertices, span, body, phase)
          if (shading && turns(span)) relight(rest.vertices, live.vertices, shading, span)
        }
      })
    }
  }
  if (lightingOnly) {
    for (const l of before) layers.push({ ...l, side: -1 })
    for (const l of after) layers.push({ ...l, side: 1 })
  } else {
    prepare(before, -1)
    prepare(after, 1)
  }
  return {
    layers,
    duration: moves.length ? (replacing ? 3450 : 2350) : 330,
    sample(t: number) {
      for (const move of moves) move(t)
      // Moving geometry is identical in both passes. Only the stationary
      // scenery, baked shadows and the records of common surfaces dissolve.
      return moves.length ? ramp(t, 0.34, 0.66) : ramp(t)
    },
  }
}
