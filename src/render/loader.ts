import { STRIDE, type Batch } from './format.ts'
import { schloss } from '../world/plate.ts'
import { boardShadow, decodeCity, decodeTerrain } from './city.ts'

async function bitmap(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}
async function binary(url: string, zipped = false) {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw Error('Modell fehlt')
  return zipped
    ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : r.arrayBuffer()
}
export async function load() {
  const base = './generated/' + schloss.paper
  const [light, data, texture, mesh, terrain, lightmap, shadow] = await Promise.all([
    bitmap(base + '.png'),
    binary(base + '.bin'),
    bitmap('./generated/karton.png'),
    binary('./innenstadt/karton.bin', true).then(decodeCity),
    binary('./innenstadt/gelaende.bin', true).then(decodeTerrain),
    bitmap('./innenstadt/licht.webp'),
    bitmap('./innenstadt/schatten.png'),
  ])
  if (!data.byteLength || data.byteLength % (3 * 4 * STRIDE)) throw Error('Modell beschädigt')
  const castle = { vertices: new Float32Array(data), light }
  const batches: Batch[] = [
    castle,
    { ...mesh, light: texture },
    { ...terrain, light: lightmap },
    { vertices: boardShadow(), light: shadow, shadow: true },
  ]
  return { batches, buildings: mesh.buildings }
}
