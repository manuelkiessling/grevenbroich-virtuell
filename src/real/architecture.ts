import { batches, materials, atlasScale, positionScale, repeatScale, stride } from '../architecture/format.ts'
import { photo } from './assets.ts'
import type { Layer } from './render.ts'

export function decode(buffer: ArrayBuffer) {
  const counts = new Uint32Array(buffer, 0, batches.length)
  const data = new Int16Array(buffer, counts.byteLength)
  if (!data.length || data.length !== counts.reduce((sum, n) => sum + n * stride, 0))
    throw Error('Ungültiges Detailmodell')
  let start = 0
  return batches.flatMap((material, i) => {
    const count = counts[i]
    if (!count) return []
    if (count % 3) throw Error('Unvollständige Fläche')
    const vertices = new Float32Array(count * 5)
    const coords = new Float32Array(count * 2)
    for (let j = 0; j < count; j++) {
      for (let k = 0; k < 5; k++) vertices[j * 5 + k] = data[start++] / (k < 3 ? positionScale : atlasScale)
      coords[2 * j] = data[start++] / repeatScale
      coords[2 * j + 1] = data[start++] / repeatScale
    }
    return [{ material, vertices, coords }]
  })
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
    parts.map(async ({ material, vertices, coords }): Promise<Layer> => ({
      image,
      vertices,
      atlas: true,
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
