import { STRIDE, type Batch } from './format.ts'
export async function load(id: string, detail: number): Promise<Batch> {
  const url = './generated/' + id + '-' + detail
  const light = new Image()
  light.src = url + '.png'
  const [data] = await Promise.all([
    fetch(url + '.bin').then((r) => {
      if (!r.ok) throw Error('Modell fehlt')
      return r.arrayBuffer()
    }),
    light.decode(),
  ])
  if (!data.byteLength || data.byteLength % (3 * 4 * STRIDE) !== 0) throw Error('Modell beschädigt')
  return { vertices: new Float32Array(data), light, detail }
}
