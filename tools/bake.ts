import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { PNG } from 'pngjs'
import { pack, geometry } from './atlas.ts'
import { crease } from './creases.ts'
import { illuminate } from './light.ts'
import { STRIDE } from '../src/render/format.ts'
import { buildSchloss } from '../src/model/schloss.ts'
import { schloss } from '../src/world/plate.ts'

const out = 'public/generated'
mkdirSync(out, { recursive: true })
const cache = 'node_modules/.cache/grevenbroich'
mkdirSync(cache, { recursive: true })
const hash = createHash('sha256')
for (const dir of ['src/model', 'src/world', 'tools']) {
  for (const name of readdirSync(dir)
    .filter((n) => n.endsWith('.ts') && !['bench.ts', 'audit.ts', 'profile.ts'].includes(n))
    .sort()) {
    hash.update(readFileSync(dir + '/' + name))
  }
}
hash.update(readFileSync('src/math.ts')).update(readFileSync('src/render/format.ts'))
const version = hash.digest('hex').slice(0, 12)
const key = schloss.paper
const dest = out + '/' + key
const stamp = cache + '/' + key
if (
  !existsSync(out + '/karton.png') ||
  !existsSync(dest + '.bin') ||
  !existsSync(dest + '.png') ||
  !existsSync(stamp) ||
  readFileSync(stamp, 'utf8') !== version
) {
  const atlas = pack(buildSchloss(), 50, 2048)
  const vertices = geometry(atlas)
  const { width, height } = atlas
  console.log(key, vertices.length / (3 * STRIDE), 'Dreiecke', width, '×', height)
  console.time(key)
  const light = illuminate(atlas)
  const png = PNG.sync.write({ width, height, data: Buffer.from(light) } as PNG, {
    colorType: 0,
    inputColorType: 0,
    inputHasAlpha: false,
  })
  writeFileSync(dest + '.bin', new Uint8Array(vertices.buffer))
  writeFileSync(dest + '.png', png)
  // The plain card has no pattern. Only the light across tiny creases varies.
  const side = 512
  const stock = Buffer.alloc(side * side)
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const bend = crease([0, 0, 1], (x + 0.5) / 128 - 2, (y + 0.5) / 128 - 2, 0)
      stock[y * side + x] = Math.round(231 * (1 + bend))
    }
  writeFileSync(
    out + '/karton.png',
    PNG.sync.write({ width: side, height: side, data: stock } as PNG, {
      colorType: 0,
      inputColorType: 0,
      inputHasAlpha: false,
    }),
  )
  writeFileSync(stamp, version)
  console.timeEnd(key)
}
