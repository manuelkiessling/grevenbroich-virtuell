import { PNG } from 'pngjs'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { application } from '../server/http.ts'
import { batches } from '../src/architecture/format.ts'
import { decode } from '../src/real/architecture.ts'
import { castle } from '../server/data/schloss.ts'
import { STRIDE } from '../src/render/format.ts'
import { schloss } from '../src/world/plate.ts'

const raw = (file: string) => readFileSync('dist/' + file)
const size = (file: string) => statSync('dist/' + file).size
const assets = readdirSync('dist/assets').map((s) => 'assets/' + s)
const all = ['index.html', 'haus.svg', ...assets]
const transition = all.filter((s) => s.startsWith('assets/transition-'))
const shell = all.filter((s) => !s.startsWith('assets/journey-') && !transition.includes(s))
let motionScripts = 0
let lazyScripts = 0
let scripts = 0
for (const f of all.filter((f) => !f.endsWith('woff2'))) {
  // Source links are user-initiated navigation. No external subresources.
  const text =
    f === 'index.html'
      ? raw(f)
          .toString()
          .replace(/<a\s[^>]*>/gi, '')
      : raw(f).toString()
  assert.doesNotMatch(text, /(?:src=|href=|url\(|fetch\()["']?(?:https?:)?\/\//i, 'Externer Bezug in ' + f)
  if (f.endsWith('.js')) {
    if (shell.includes(f)) scripts += gzipSync(raw(f)).length
    else if (transition.includes(f)) motionScripts += gzipSync(raw(f)).length
    else lazyScripts += gzipSync(raw(f)).length
  }
}
assert.ok(scripts <= 18000, 'JavaScript-Budget überschritten')
assert.ok(lazyScripts <= 10500, 'JavaScript-Budget der 3D-Zeitreise überschritten')
assert.ok(motionScripts > 0 && motionScripts <= 4200, 'JavaScript-Budget der Animation überschritten')
console.log(
  'JavaScript gzip',
  scripts,
  'Byte beim Start,',
  lazyScripts,
  'Byte bei Zeitreise,',
  motionScripts,
  'Byte beim ersten animierten Wechsel',
)
const base = 'generated/' + schloss.paper
const mesh = size(base + '.bin')
const texture = raw(base + '.png')
const paperBytes = shell.reduce((sum, f) => sum + size(f), 0) + mesh + texture.length
const triangles = mesh / (STRIDE * 4 * 3)
console.log(
  schloss.title,
  triangles,
  'Dreiecke',
  Math.ceil(paperBytes / 1024),
  'KiB inkl. Oberfläche und Schriften',
)
assert.ok(Number.isInteger(triangles) && triangles <= 1200)
assert.ok(texture.readUInt32BE(16) <= 2048 && texture.readUInt32BE(20) <= 2048)
assert.ok(paperBytes <= 650 * 1024, 'Budget des Papierschlosses überschritten')
const cityBytes = readdirSync('dist/innenstadt').reduce((total, f) => total + size('innenstadt/' + f), 0)
const card = PNG.sync.read(raw('generated/karton.png'))
assert.equal(card.width, 512)
assert.equal(card.height, 512)
for (let i = 0; i < card.data.length; i += 4) {
  const light = card.data[i]
  assert.ok(
    light >= 215 &&
      light <= 247 &&
      light === card.data[i + 1] &&
      light === card.data[i + 2] &&
      card.data[i + 3] === 255,
    'Karton darf nur leichte Helligkeitsunterschiede enthalten',
  )
}
const firstLoad = cityBytes + paperBytes + size('generated/karton.png')
console.log('Innenstadt einschließlich Oberfläche und Schloss', Math.ceil(firstLoad / 1024), 'KiB')
assert.ok(firstLoad <= 2550 * 1024, 'Transferbudget der Innenstadt überschritten')
for (const { id } of castle.models) {
  const base = 'generated/' + id
  const mesh = raw(base + '.bin')
  const groups = decode(Uint8Array.from(mesh).buffer)
  const atlas = raw(base + '.png')
  assert.ok(atlas.readUInt32BE(16) <= 2048 && atlas.readUInt32BE(20) <= 2048)
  let bytes = mesh.length + atlas.length
  for (const { material } of groups) {
    if (material === batches[0]) continue
    const tile = raw('generated/' + material + '.png')
    const size = tile.readUInt32BE(16)
    assert.ok(size === tile.readUInt32BE(20) && size <= 512 && (size & (size - 1)) === 0)
    bytes += tile.length
  }
  console.log('Detailmodell', id, Math.ceil(bytes / 1024), 'KiB auf Abruf')
  assert.ok(bytes < 5500 * 1024, 'Transferbudget der Detailansicht überschritten')
}

const photographs = readdirSync('dist/schloss')
  .filter((n) => n.includes('.'))
  .reduce((n, f) => n + size('schloss/' + f), 0)
console.log('Fotos separat', Math.round(photographs / 1024), 'KiB')
assert.ok(photographs <= 1200 * 1024, 'Budget der Schlossfotos überschritten')

{
  const folder = 'schloss/epochen/'
  const bytes = readdirSync('dist/' + folder).reduce((n, f) => n + size(folder + f), 0)
  assert.ok(bytes < 3000 * 1024, 'Transferbudget des Bildarchivs überschritten')
  console.log('Bildarchiv', Math.ceil(bytes / 1024), 'KiB auf Abruf')
}

// The HTTP backend and the static export expose the same representation.
for (const [path, body] of application('dist')) {
  assert.equal(raw(path).toString(), body, 'API-Export weicht ab: ' + path)
}
