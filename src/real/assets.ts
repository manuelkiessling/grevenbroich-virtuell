import { schlossMap, schloss } from '../world/plate.ts'
import { imageFor, type PlaceDetails, type Moment } from '../domain/catalog.ts'
import type { Layer } from './render.ts'

const photos = new Map<string, Promise<HTMLImageElement>>()
export function photo(name: string) {
  const cached = photos.get(name)
  if (cached) return cached
  const image = new Image()
  image.src = './' + name
  const ready = image
    .decode()
    .then(() => image)
    .catch((e) => {
      photos.delete(name)
      throw e
    })
  photos.set(name, ready)
  if (photos.size > 12) photos.delete(photos.keys().next().value!)
  return ready
}

export function uv(x: number, z: number) {
  const [west, south, east, north] = schlossMap.bounds
  return [(schloss.anchor[0] + x - west) / (east - west), (north - schloss.anchor[1] + z) / (north - south)]
}

export function ground(image: HTMLImageElement, y: number): Layer {
  const vertex = (x: number, z: number) => [x, y, z, ...uv(x, z)]
  // A grid limits near-plane rejection to cells behind the camera when panning.
  const data: number[] = []
  for (let row = 0; row < 12; row++)
    for (let col = 0; col < 15; col++) {
      const x = col * 10 - 73,
        z = row * 10 - 58
      const a = vertex(x, z),
        b = vertex(x + 10, z),
        c = vertex(x + 10, z + 10),
        d = vertex(x, z + 10)
      data.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  return { vertices: new Float32Array(data), image, terrain: true }
}

async function part({ geometry, texture }: { geometry: string; texture: string }): Promise<Layer> {
  const [image, bytes] = await Promise.all([
    photo(texture),
    fetch('./' + geometry).then((r) => {
      if (!r.ok) throw Error('Fehlende Mesh-Kachel')
      return r.arrayBuffer()
    }),
  ])
  if (!bytes.byteLength || bytes.byteLength % 30) throw Error('Ungültige Mesh-Kachel')
  const packed = new Int16Array(bytes)
  const vertices = Float32Array.from(packed, (n, i) => (i % 5 < 3 ? n / 500 : n / 30000))
  return { vertices, image }
}
const scans = new WeakMap<Moment, Promise<Layer[]>>()
export function survey(place: PlaceDetails, moment: Extract<Moment, { kind: 'survey' }>) {
  const cached = scans.get(moment)
  if (cached) return cached
  const scan = Promise.all([
    ...moment.parts.map(part),
    photo(imageFor(place, moment.aerial)).then((img) => ground(img, 0.42)),
  ]).catch((e) => {
    scans.delete(moment)
    throw e
  })
  scans.set(moment, scan)
  return scan
}
