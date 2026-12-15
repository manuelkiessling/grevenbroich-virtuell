import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { PNG } from 'pngjs'
import { buildModel } from '../src/model/scene.ts'
import { pack, geometry } from './atlas.ts'
import { illuminate } from './light.ts'
import { STRIDE } from '../src/render/format.ts'
import { buildSchloss } from '../src/model/schloss.ts'
import { study, schloss } from '../src/world/plate.ts'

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
const scenes = [
  { id: schloss.id, levels: [2], build: buildSchloss },
  { id: study.id, levels: [0, 1, 2], build: buildModel },
] as const
for (const scene of scenes)
  for (const detail of scene.levels) {
    const key = scene.id + '-' + detail
    const dest = out + '/' + key
    const stamp = cache + '/' + key
    if (
      existsSync(dest + '.bin') &&
      existsSync(dest + '.png') &&
      existsSync(stamp) &&
      readFileSync(stamp, 'utf8') === version
    )
      continue
    const faces = scene.build(detail)
    faces.push({
      color: 'floor',
      points: [
        [-8, -0.441, 6],
        [8, -0.441, 6],
        [8, -0.441, -6],
        [-8, -0.441, -6],
      ],
      twoSided: false,
    })
    const atlas = pack(faces, [14, 28, 50][detail], [512, 1024, 2048][detail])
    const vertices = geometry(atlas)
    const { width, height } = atlas
    console.log(key, vertices.length / (3 * STRIDE), 'Dreiecke', width, '×', height)
    console.time(key)
    const light = illuminate(atlas, detail)
    const png = PNG.sync.write({ width, height, data: Buffer.from(light) } as PNG, {
      colorType: 0,
      inputColorType: 0,
      inputHasAlpha: false,
    })
    writeFileSync(dest + '.bin', new Uint8Array(vertices.buffer))
    writeFileSync(dest + '.png', png)
    writeFileSync(stamp, version)
    console.timeEnd(key)
  }
