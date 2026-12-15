import { STRIDE, type Block } from './format.ts'
import { city, schloss, toModel } from '../world/plate.ts'

// Quantised city polygons. Expand only once after decompression. One paper
// colour per polygon, one pair of material coordinates per corner.
export function decodeCity(bytes: ArrayBuffer) {
  const view = new DataView(bytes)
  if (view.getUint32(0) !== 0x47565031) throw Error('Ungültige Stadtplatte')
  const buildings = view.getUint32(4, true),
    trees = view.getUint32(8, true),
    count = view.getUint32(12, true)
  let i = 16,
    at = 0
  const blocks: Block[] = []
  const data = new Float32Array(Math.ceil(bytes.byteLength / 6) * STRIDE)
  const pos = (k: number) => (view.getInt16(k, true) / 32) * schloss.unitsPerMetre
  for (let b = 0; b < count; b++) {
    const l = pos(i),
      t = pos(i + 2),
      r = pos(i + 4),
      bottom = pos(i + 6)
    const small = !!view.getUint32(i + 8, true)
    const end = i + 16 + view.getUint32(i + 12, true),
      start = at / STRIDE
    i += 16
    let minY = Infinity,
      maxY = -Infinity
    while (i < end) {
      const n = view.getUint8(i)
      if (n !== 3 && n !== 4) throw Error('Ungültige Papierfläche')
      const red = view.getUint8(i + 1) / 255,
        green = view.getUint8(i + 2) / 255,
        blue = view.getUint8(i + 3) / 255
      i += 4
      for (let k = 0; k < (n === 3 ? 3 : 6); k++) {
        const j = i + (k < 3 ? k : k === 3 ? 0 : k - 2) * 8
        const x = pos(j),
          y = pos(j + 2),
          z = pos(j + 4)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
        data[at++] = x
        data[at++] = y
        data[at++] = z
        data[at++] = (view.getUint8(j + 6) + 0.5) / 256
        data[at++] = (view.getUint8(j + 7) + 0.5) / 256
        data[at++] = red
        data[at++] = green
        data[at++] = blue
        data[at++] = 0.56 * x + 0.16 * z
        data[at++] = 0.56 * y + 0.47 * z
      }
      i += n * 8
    }
    if (i !== end || l > r || t > bottom || minY > maxY) throw Error('Ungültiger Stadtblock')
    blocks.push({
      start,
      count: at / STRIDE - start,
      y: (minY + maxY) / 2,
      dy: (maxY - minY) / 2,
      x: (l + r) / 2,
      z: (t + bottom) / 2,
      dx: (r - l) / 2,
      dz: (bottom - t) / 2,
      small,
    })
  }
  if (i !== bytes.byteLength || !count || !at) throw Error('Ungültige Stadtplatte')
  return { vertices: data.subarray(0, at), blocks, buildings, trees }
}

const [west, south, east, north] = city.bounds
const [x0, , z0] = toModel(schloss, west, north, schloss.unitsPerMetre)
const [x1, , z1] = toModel(schloss, east, south, schloss.unitsPerMetre)

// Each cut carries a single paper colour. The second texture contains only
// lighting and is registered to the entire board, including its cut edges.
export function decodeTerrain(bytes: ArrayBuffer) {
  const view = new DataView(bytes)
  if (view.getUint32(0) !== 0x47565431) throw Error('Ungültiges Gelände')
  const count = view.getUint32(4, true)
  const blocks: Block[] = []
  const triangles = view.getUint32(8, true)
  if (!triangles || triangles > bytes.byteLength / 6) throw Error('Ungültige Geländeflächen')
  const data = new Float32Array(triangles * 3 * STRIDE)
  const pos = (k: number) => (view.getInt16(k, true) / 32) * schloss.unitsPerMetre
  let offset = 12,
    at = 0
  for (let block = 0; block < count; block++) {
    const n = view.getUint16(offset, true),
      faces = view.getUint16(offset + 2, true)
    if (!n || !faces) throw Error('Leeres Geländestück')
    const table = offset + 4,
      start = at / STRIDE
    offset = table + n * 6
    let l = Infinity,
      r = -Infinity,
      t = Infinity,
      b = -Infinity,
      low = Infinity,
      high = -Infinity
    for (let i = 0; i < faces; i++) {
      const corners = view.getUint8(offset)
      if (corners !== 3 && corners !== 4) throw Error('Ungültiger Zuschnitt')
      const red = view.getUint8(offset + 1) / 255,
        green = view.getUint8(offset + 2) / 255,
        blue = view.getUint8(offset + 3) / 255
      offset += 4
      for (let j = 0; j < (corners === 3 ? 3 : 6); j++) {
        const index = view.getUint16(offset + 2 * (j < 3 ? j : j === 3 ? 0 : j - 2), true)
        if (index >= n) throw Error('Unbekannter Geländepunkt')
        const k = table + index * 6
        const x = pos(k),
          y = pos(k + 2),
          z = pos(k + 4)
        l = Math.min(l, x)
        r = Math.max(r, x)
        t = Math.min(t, z)
        b = Math.max(b, z)
        low = Math.min(low, y)
        high = Math.max(high, y)
        data[at++] = x
        data[at++] = y
        data[at++] = z
        data[at++] = Math.min(0.99975, Math.max(0.00025, (x - x0) / (x1 - x0)))
        data[at++] = Math.min(0.99975, Math.max(0.00025, (z - z0) / (z1 - z0)))
        data[at++] = red
        data[at++] = green
        data[at++] = blue
        data[at++] = x * 0.56 + y
        data[at++] = z * 0.56 + y * 0.55
      }
      offset += 2 * corners
    }
    blocks.push({
      start,
      count: at / STRIDE - start,
      x: (l + r) / 2,
      y: (low + high) / 2,
      z: (t + b) / 2,
      dx: (r - l) / 2,
      dy: (high - low) / 2,
      dz: (b - t) / 2,
      small: false,
    })
  }
  if (at !== data.length || offset !== bytes.byteLength) throw Error('Ungültiges Gelände')
  return { vertices: data, blocks }
}

export function boardShadow() {
  const data = []
  for (const i of [0, 1, 2, 0, 2, 3]) {
    const left = i === 0 || i === 3,
      top = i < 2
    data.push(
      left ? x0 - 12 : x1 + 12,
      -2.01,
      top ? z0 - 12 : z1 + 12,
      left ? 0.002 : 0.998,
      top ? 0.002 : 0.998,
      0,
      0,
      0,
      0,
      0,
    )
  }
  return Float32Array.from(data)
}
