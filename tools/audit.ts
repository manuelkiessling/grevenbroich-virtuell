import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { STRIDE } from '../src/render/format.ts'
import { study } from '../src/world/plate.ts'

const raw = (file: string) => readFileSync('dist/' + file)
const size = (file: string) => statSync('dist/' + file).size
const assets = readdirSync('dist/assets').map((s) => 'assets/' + s)
const shell = ['index.html', 'haus.svg', ...assets]
let scripts = 0
for (const f of shell.filter((f) => !f.endsWith('woff2'))) {
  const text = raw(f).toString()
  assert.doesNotMatch(text, /(?:src=|href=|url\(|fetch\()["']?(?:https?:)?\/\//i, 'Externer Bezug in ' + f)
  if (f.endsWith('.js')) scripts += gzipSync(raw(f)).length
}
assert.ok(scripts <= 18000, 'JavaScript-Budget überschritten')
for (const d of [0, 1, 2]) {
  const base = 'generated/' + study.id + '-' + d
  const mesh = size(base + '.bin')
  const texture = raw(base + '.png')
  const bytes = shell.reduce((sum, f) => sum + size(f), 0) + mesh + texture.length
  const triangles = mesh / (STRIDE * 4 * 3)
  console.log(
    'Stufe',
    d + 1,
    triangles,
    'Dreiecke,',
    Math.round(bytes / 1024),
    'KiB inkl. Oberfläche und Schriften',
  )
  assert.ok(Number.isInteger(triangles) && triangles <= [210, 345, 430][d])
  assert.ok(texture.readUInt32BE(16) <= 2048 && texture.readUInt32BE(20) <= 2048)
  assert.ok(bytes <= [180, 300, 550][d] * 1024, 'Transferbudget der Stufe ' + (d + 1) + ' überschritten')
}
