import { STRIDE } from './format.ts'

// Roof, cut edge, facade, lawn, early / late foliage, water, door.
const colors = [
  'd45838 b0442f f8dfaf adc266 eaaa39 8fae49 5fb6ba 30756b',
  '507184 354d62 f6d49a a4bd70 df753a b1be55 64b9b6 a44738',
  'cc7931 a55128 fff0cd b9c36f c95936 638951 5fabb6 446980',
  '447572 315654 f3b886 97b762 edb450 75a853 57a9b5 9d4732',
  'b74c46 903a32 f5eac8 b9c766 9eae4b e19148 59b5ac 386d61',
  '986349 754328 d5dfb8 99b56a d8bb4b 519363 5facb5 b84e32',
  'ba5131 923b2c f6d197 a6bd71 b4bc54 629e61 60b4b1 385668',
  '495d69 39444c f2ddb7 b4bf67 cf813b 84ae56 4eacb4 327865',
].map((row) => row.split(' ').map((hex) => Number.parseInt(hex, 16)))

const cache = new WeakMap<Float32Array, Float32Array[]>()
export function variations(vertices: Float32Array) {
  const found = cache.get(vertices)
  if (found) return found
  const options = colors.map((row, id) => {
    if (!id) return vertices
    const copy = vertices.slice()
    for (let i = 5; i < copy.length; i += STRIDE) {
      const color =
        Math.round(copy[i] * 255) * 65536 +
        Math.round(copy[i + 1] * 255) * 256 +
        Math.round(copy[i + 2] * 255)
      const idx = colors[0].indexOf(color)
      if (idx < 0) continue
      const tint = row[idx]
      copy[i] = (tint >> 16) / 255
      copy[i + 1] = ((tint >> 8) & 255) / 255
      copy[i + 2] = (tint & 255) / 255
    }
    return copy
  })
  cache.set(vertices, options)
  return options
}
