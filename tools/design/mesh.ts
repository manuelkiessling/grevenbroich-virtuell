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
  const buffer = new ArrayBuffer(batches.length * 4 + n * stride * 2)
  const counts = new Uint32Array(buffer, 0, batches.length)
  const out = new Int16Array(buffer, counts.byteLength)
  let index = 0
  function write(value: number) {
    const fixed = Math.round(value)
    if (!Number.isFinite(fixed) || Math.abs(fixed) > 32767) throw Error('Mesh coordinate overflow')
    out[index++] = fixed
  }
  for (const [batch, material] of batches.entries()) {
    const k = material === 'solid' ? 0 : repeatScale / materials[material]
    for (const f of cuts) {
      if (f.material !== material) continue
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
          counts[batch]++
        }
      }
    }
  }
  if (index !== out.length) throw Error('Unknown material')
  return Buffer.from(buffer)
}
