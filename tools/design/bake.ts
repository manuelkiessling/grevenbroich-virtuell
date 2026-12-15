import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { PNG } from 'pngjs'
import { architecture } from '../../src/architecture/castle.ts'
import { batches } from '../../src/architecture/format.ts'
import { charts, encode } from './mesh.ts'
import { daylight } from './daylight.ts'
import { leaves } from './leaves.ts'
import { swatch } from './materials.ts'

const path = 'public/generated/'
const cache = 'node_modules/.cache/grevenbroich/'
for (const dir of [path, cache]) mkdirSync(dir, { recursive: true })
const hash = createHash('sha256')
for (const dir of ['src/architecture', 'tools/design'])
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .sort())
    hash.update(readFileSync(dir + '/' + file))
for (const file of ['src/math.ts', 'src/world/rings.ts', 'tools/atlas.ts', 'tools/light.ts'])
  hash.update(readFileSync(file))
const version = hash.digest('hex')
const stamp = cache + 'castle'
const outputs = new Map<string, Buffer>()
function png(name: string, width: number, height: number, data: Buffer) {
  outputs.set(
    name + '.png',
    PNG.sync.write({ width, height, data } as PNG, { colorType: 2, inputColorType: 2, inputHasAlpha: false }),
  )
}
const files = ['castle', 'palas']
  .flatMap((id) => [id + '.bin', id + '.png'])
  .concat(batches.slice(1).map((m) => m + '.png'))
if (
  !files.every((file) => existsSync(path + file)) ||
  !existsSync(stamp) ||
  readFileSync(stamp, 'utf8') !== version
) {
  const foliage = leaves(256)
  outputs.set('canopy.png', PNG.sync.write({ width: 256, height: 256, data: foliage } as PNG))
  for (const early of [false, true]) {
    const id = early ? 'palas' : 'castle'
    const atlas = charts(architecture(early))
    console.time(id)
    console.log(
      id,
      atlas.cuts.reduce((sum, c) => sum + c.points.length - 2, 0),
      'Dreiecke',
      atlas.width,
      '×',
      atlas.height,
    )
    outputs.set(id + '.bin', encode(atlas))
    png(id, atlas.width, atlas.height, daylight(atlas, foliage))
    console.timeEnd(id)
  }
  for (const m of batches)
    if (m !== 'solid' && m !== 'canopy') {
      const size = m === 'brick' || m === 'slate' ? 512 : 256
      png(m, size, size, swatch(m, size))
    }
  for (const [file, bytes] of outputs) writeFileSync(path + file, bytes)
  writeFileSync(stamp, version)
}
