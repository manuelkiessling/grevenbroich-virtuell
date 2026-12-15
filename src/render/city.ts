import { STRIDE, type Block } from './format.ts'
import { city, schloss, toModel } from '../world/plate.ts'
import type { Point } from '../math.ts'

// Quantised city polygons. Expand only once after decompression. One paper
// colour per polygon, one pair of print coordinates per corner.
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
    if (i !== end || l > r || t > bottom) throw Error('Ungültiger Stadtblock')
    blocks.push({
      start,
      count: at / STRIDE - start,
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

export function board(part: 'ground' | 'edge' | 'shadow') {
  const v: number[] = []
  const [w, s, e, n] = city.bounds
  const [a, , b] = toModel(schloss, w, n, schloss.unitsPerMetre),
    [c, , d] = toModel(schloss, e, s, schloss.unitsPerMetre)
  const rect = (y: number, p = 0): Point[] => [
    [a - p, y, b - p],
    [c + p, y, b - p],
    [c + p, y, d + p],
    [a - p, y, d + p],
  ]
  function quad(pts: Point[], tint: number[]) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = pts[i]
      const u =
        part === 'shadow'
          ? i === 0 || i === 3
            ? 0.002
            : 0.998
          : part === 'edge'
            ? 0.97
            : i === 0 || i === 3
              ? 0.00025
              : 0.99975
      const t =
        part === 'shadow' ? (i < 2 ? 0.002 : 0.998) : part === 'edge' ? 0.97 : i < 2 ? 0.00025 : 0.99975
      v.push(x, y, z, u, t, ...tint, x * 0.56 + y, y * 0.55 + z * 0.56)
    }
  }
  if (part === 'shadow') quad(rect(-2.01, 12), [0, 0, 0])
  else if (part === 'ground') quad(rect(-0.004), [0.945, 0.94, 0.936])
  else {
    let top = rect(-0.004)
    for (const [h, r, g, b] of [
      [-0.35, 0.65, 0.71, 0.29],
      [-0.54, 0.99, 0.86, 0.54],
      [-1.85, 0.78, 0.54, 0.32],
      [-2, 0.58, 0.35, 0.2],
    ]) {
      const low = rect(h)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        quad([top[i], top[j], low[j], low[i]], [r, g, b])
      }
      top = low
    }
  }
  return Float32Array.from(v)
}
