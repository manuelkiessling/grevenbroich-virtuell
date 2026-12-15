import type { Directory, Part } from '../../src/architecture/parts.ts'
import { dot, minus } from '../../src/math.ts'
import { finishes, type Site } from '../../src/architecture/structure.ts'
import {
  batches,
  materials,
  positionScale,
  atlasScale,
  repeatScale,
  stride,
} from '../../src/architecture/format.ts'
import { pack } from '../atlas.ts'

export function charts(site: Site) {
  const faces = site.faces.map((source) => ({
    source,
    points: source.points,
    color: finishes[source.finish][0],
    twoSided: true,
    material: finishes[source.finish][1] ?? 'solid',
  }))
  const atlas = pack(faces, (f) => f.source.scale * 16, 2048)
  if (atlas.height > 2048) throw Error('Light atlas overflow')
  return atlas
}
export type Charts = ReturnType<typeof charts>
export function encode({ cuts, width, height }: Charts) {
  const n = cuts.reduce((sum, c) => sum + 3 * (c.points.length - 2), 0)
  // Keep contiguous ranges for each feature within a material batch. The
  // resting model still needs only one draw call per material.
  const parts: Part[] = []
  const ids = new Map<Part, number>()
  function id(part?: Part) {
    if (!part) return -1
    if (!ids.has(part)) {
      ids.set(part, parts.length)
      parts.push(part)
    }
    return ids.get(part)!
  }
  const spans = batches.map(() => [] as number[])
  const sorted = cuts.map((f) => ({ ...f, slot: id(f.source.part) })).sort((a, b) => a.slot - b.slot)
  const out = new Int16Array(n * stride)
  let index = 0
  function write(value: number) {
    const fixed = Math.round(value)
    if (!Number.isFinite(fixed) || Math.abs(fixed) > 32767) throw Error('Mesh coordinate overflow')
    out[index++] = fixed
  }
  for (const [batch, material] of batches.entries()) {
    const k = material === 'solid' ? 0 : repeatScale / materials[material]
    const spansForMaterial = spans[batch]
    for (const f of sorted) {
      if (f.material !== material) continue
      if (spansForMaterial.at(-2) !== f.slot) spansForMaterial.push(f.slot, 0)
      spansForMaterial[spansForMaterial.length - 1] += 3 * (f.points.length - 2)
      for (let j = 2; j < f.points.length; j++) {
        for (const q of [f.points[0], f.points[j - 1], f.points[j]]) {
          const local = minus(q, f.origin)
          for (const p of q) write(p * positionScale)
          write(((f.x + 1 + dot(local, f.u) * f.scale) * atlasScale) / width)
          write(((f.y + 1 + dot(local, f.v) * f.scale) * atlasScale) / height)
          // Align all masonry courses, even across separately cut openings.
          if (material === 'canopy') {
            const index = f.points.indexOf(q)
            write(index === 1 || index === 2 ? repeatScale : 0)
            write(index >= 2 ? repeatScale : 0)
          } else {
            write(dot(q, f.source.u) * k)
            write(dot(q, f.source.v) * k)
          }
        }
      }
    }
  }
  if (index !== out.length) throw Error('Unknown material')
  const directory: Directory = { parts, spans }
  const header = Buffer.from(JSON.stringify(directory))
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(header.length)
  return Buffer.concat([prefix, header, Buffer.alloc(header.length % 2), Buffer.from(out.buffer)])
}
