import { STRIDE, type Batch } from './format.ts'
import { schloss } from '../world/plate.ts'
import { board, decodeCity } from './city.ts'

async function print(url: string) {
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
  const [light, data, texture, mesh, map, shadow] = await Promise.all([
    print(base + '.png'),
    binary(base + '.bin'),
    print('./innenstadt/druck.png'),
    binary('./innenstadt/stadt.bin', true).then(decodeCity),
    print('./innenstadt/boden.webp'),
    print('./innenstadt/schatten.png'),
  ])
  if (!data.byteLength || data.byteLength % (3 * 4 * STRIDE)) throw Error('Modell beschädigt')
  const castle = { vertices: new Float32Array(data), light }
  const batches: Batch[] = [
    castle,
    { ...mesh, light: texture },
    { vertices: board('edge'), light: texture },
    { vertices: board('ground'), light: map },
    { vertices: board('shadow'), light: shadow, shadow: true },
  ]
  return { batches, buildings: mesh.buildings }
}
