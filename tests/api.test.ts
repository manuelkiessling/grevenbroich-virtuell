import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { catalog } from '../server/catalog.ts'
import { castle } from '../server/data/schloss.ts'
import { api, application } from '../server/http.ts'
import { imageFor, type PlaceDetails } from '../src/domain/catalog.ts'

test('Der Ortskatalog ist chronologisch und löst jede Quellenreferenz auf', () => {
  const data = application('public')
  const index = JSON.parse(data.get('api/v1/places.json')!)
  const place: PlaceDetails = JSON.parse(data.get('api/v1/places/altes-schloss.json')!)
  assert.equal(index[0].years.length, 19)
  assert.deepEqual(index[0].modelYears, [1909, 2025])
  assert.equal(imageFor(place, place.moments[0].images[0]), 'schloss/giebel-1909.webp')
  assert.throws(() => imageFor(place, 'missing'))
  assert.equal(place.moments.at(-1)?.year, 2025)
  for (const year of index[0].years) {
    const { moment, sources } = JSON.parse(data.get('api/v1/places/altes-schloss/years/' + year + '.json')!)
    assert.equal(moment.year, year)
    assert.ok(sources.length > 0)
    assert.deepEqual(
      sources.map((s: { id: string }) => s.id),
      moment.images,
    )
  }
})
test('Fehler im Quellenbestand stoppen den Import vor der Veröffentlichung', () => {
  const bad = (change: (p: PlaceDetails) => void) => {
    const p = structuredClone(castle)
    change(p)
    assert.throws(() => catalog([p], () => true))
  }
  bad((p) => (p.moments[0].images[0] = 'nicht-vorhanden'))
  bad((p) => (p.moments[1].year = p.moments[0].year))
  bad((p) => (p.sources[3].file = '../extern.jpg'))
  bad((p) => (p.sources[0].license = ''))
  bad((p) => (p.moments[0].images[0] = 'south'))
  bad((p) => p.comparisons.air.reverse())
  bad((p) => (p.comparisons.ground = ['archive']))
  bad((p) => (p.map.height = 42))
  bad((p) => p.models[0].references.push('missing'))
  bad((p) => p.models.reverse())
  bad((p) => (p.models = []))
  bad((p) => (p.models[0].year = 2025))
  bad((p) => (p.models[1].id = '../test'))
  bad((p) => (p.models[0].references = ['lod2']))
  assert.throws(() => catalog([castle], () => false), /Datei fehlt/)
  assert.throws(() => catalog([castle, castle], () => true), /Doppelter Ort/)
})
test('HTTP liefert nur bekannte Zeitstände und unterstützt bedingte GETs', async (t) => {
  const service = api(application('public'))
  const server = createServer((req, res) => service(req, res, () => res.end('static')))
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  t.after(() => server.close())
  const addr = server.address()
  assert.ok(addr && typeof addr !== 'string')
  const host = 'http://127.0.0.1:' + addr.port
  const url = host + '/api/v1/places/altes-schloss/years/'
  const res = await fetch(url + '2008.json')
  assert.equal(res.status, 200)
  assert.ok((await res.json()).moment.images.includes('south'))
  const etag = res.headers.get('etag')!
  assert.ok(etag)
  assert.equal((await fetch(url + '2008.json', { headers: { 'If-None-Match': etag } })).status, 304)
  assert.equal(await (await fetch(url + '2008.json', { method: 'HEAD' })).text(), '')
  assert.equal((await fetch(url + '2009.json')).status, 404)
  assert.equal((await fetch(url + '2025.json', { method: 'PUT' })).status, 405)
  assert.equal(await (await fetch(host + '/')).text(), 'static')
})

test('Modellquellen und Fotojahre sind im Katalog getrennt nachvollziehbar', () => {
  const data = application('public')
  for (const m of castle.models) {
    const { model, sources } = JSON.parse(data.get('api/v1/places/altes-schloss/models/' + m.id + '.json')!)
    assert.equal(model.year, m.year)
    assert.deepEqual(new Set(sources.map((source: { id: string }) => source.id)), new Set(m.references))
    assert.ok(m.references.includes('lod2'))
  }
})
