import { kinds, type Directory, type Range } from '../architecture/parts.ts'
import { batches, materials, atlasScale, positionScale, repeatScale, stride } from '../architecture/format.ts'
import { photo } from './assets.ts'
import type { Layer } from './render.ts'

export function decode(buffer: ArrayBuffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const { parts, spans }: Directory = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  const data = new Int16Array(buffer, 4 + length + (length % 2))
  if (!data.length || spans.length !== batches.length || parts.some((p) => !kinds.includes(p.kind)))
    throw Error('Ungültiges Detailmodell')
  let start = 0
  const layers = batches.flatMap((material, i) => {
    const entries = spans[i],
      ranges: Range[] = []
    let count = 0
    for (let j = 0; j < entries.length; j += 2) {
      const id = entries[j],
        n = entries[j + 1]
      if (
        (id !== -1 && !parts[id]) ||
        !Number.isInteger(n) ||
        n <= 0 ||
        n % 3 ||
        start + (count + n) * stride > data.length
      )
        throw Error('Ungültiges Bauteil')
      ranges.push({ part: parts[id], start: count, end: count + n })
      count += n
    }
    if (!count) return []
    const vertices = new Float32Array(count * 5)
    const coords = new Float32Array(count * 2)
    for (let j = 0; j < count; j++) {
      for (let k = 0; k < 5; k++) vertices[j * 5 + k] = data[start++] / (k < 3 ? positionScale : atlasScale)
      coords[2 * j] = data[start++] / repeatScale
      coords[2 * j + 1] = data[start++] / repeatScale
    }
    return [{ material, vertices, coords, ranges }]
  })
  if (start !== data.length) throw Error('Ungültiges Detailmodell')
  return layers
}
async function load(id: string) {
  const path = 'generated/' + id
  const [image, parts] = await Promise.all([
    photo(path + '.png'),
    fetch('./' + path + '.bin').then(async (response) => {
      if (!response.ok) throw Error('Modell fehlt')
      return decode(await response.arrayBuffer())
    }),
  ])
  return Promise.all(
    parts.map(async ({ material, vertices, coords, ranges }): Promise<Layer> => ({
      image,
      vertices,
      atlas: true,
      ranges,
      detail:
        material === 'solid'
          ? undefined
          : {
              coords,
              material,
              period: materials[material],
              image: await photo('generated/' + material + '.png'),
            },
    })),
  )
}
const cache = new Map<string, Promise<Layer[]>>()
export function model(id: string) {
  if (!cache.has(id))
    cache.set(
      id,
      load(id).catch((e) => {
        cache.delete(id)
        throw e
      }),
    )
  return cache.get(id)!
}
