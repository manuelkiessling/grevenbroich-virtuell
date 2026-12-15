import type { PlaceDetails } from '../src/domain/catalog.ts'

type CheckFile = (path: string) => boolean
function ensure(ok: unknown, issue: string): asserts ok {
  if (!ok) throw new Error(issue)
}

function validate(place: PlaceDetails, exists: CheckFile) {
  const check = (path: string) => {
    ensure(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(jpg|webp)$/.test(path), 'Ungültiger lokaler Pfad ' + path)
    ensure(exists(path), 'Datei fehlt ' + path)
  }
  ensure(/^[a-z0-9-]+$/.test(place.id) && place.title.trim(), 'Ungültiger Ort')
  const {
    bounds: [w, s, e, n],
    width,
    height,
  } = place.map
  const [x, y] = place.anchor
  ensure(
    x > w && x < e && y > s && y < n && width > 0 && height > 0 && (e - w) * height === (n - s) * width,
    'Kartenraster passt nicht zum Ort',
  )
  const sources = new Map(place.sources.map((r) => [r.id, r]))
  ensure(sources.size === place.sources.length, 'Doppelte Quelle')
  for (const src of sources.values()) {
    ensure(
      src.credit.trim() && src.license.trim() && src.date.trim() && src.url.startsWith('https://'),
      'Unvollständige Quelle ' + src.id,
    )
    if (src.kind === 'photo' || src.kind === 'orthophoto') ensure(src.file, 'Bild fehlt ' + src.id)
    if (src.file) check(src.file)
  }
  ensure(place.moments.length, 'Keine Zeitstände')
  let previous = 0
  for (const m of place.moments) {
    ensure(Number.isInteger(m.year) && m.year > previous, 'Zeitstände doppelt oder unsortiert')
    previous = m.year
    ensure(m.images.length && new Set(m.images).size === m.images.length, 'Ungültige Bildauswahl')
    for (const id of m.images) {
      const image = sources.get(id)
      ensure(image?.file && image.date.startsWith(String(m.year)), 'Aufnahme fehlt oder falsch datiert')
    }
  }
  ensure(place.models.length, 'Keine Bauzustände')
  previous = 0
  const models = new Set<string>()
  for (const model of place.models) {
    ensure(/^[a-z0-9-]+$/.test(model.id) && !models.has(model.id), 'Ungültiges Detailmodell')
    models.add(model.id)
    ensure(model.title.trim() && model.provenance.trim() && model.note.trim(), 'Modellbeschreibung fehlt')
    ensure(Number.isInteger(model.year) && model.year > previous, 'Bauzustände doppelt oder unsortiert')
    previous = model.year
    const refs = model.references.map((id) => sources.get(id))
    ensure(
      refs.every(Boolean) &&
        refs.some((s) => s?.kind === 'elevation') &&
        refs.some((s) => s?.kind === 'photo'),
      'Modellquellen fehlen',
    )
  }
  for (const group of ['ground', 'air'] as const) {
    const sequence = place.comparisons[group]
    ensure(sequence.length >= 2, 'Vergleich unvollständig')
    let last = 0
    for (const id of sequence) {
      const src = sources.get(id)
      ensure(src?.kind === (group === 'air' ? 'orthophoto' : 'photo'), 'Vergleich mit falscher Perspektive')
      const year = Number(src.date.slice(0, 4))
      ensure(year > last, 'Vergleich falsch sortiert')
      last = year
    }
  }
}

/** Build an immutable read model. Source adapters and HTTP share no state. */
export function catalog(places: PlaceDetails[], exists: CheckFile) {
  const entries = new Map<string, string>()
  const put = (key: string, record: unknown) => entries.set('api/v1/' + key + '.json', JSON.stringify(record))
  ensure(new Set(places.map((p) => p.id)).size === places.length, 'Doppelter Ort')
  const index = places.map((place) => {
    validate(place, exists)
    const { id, title, district, anchor, crs, sources, moments, comparisons } = place
    const base = 'places/' + id
    const resolve = (ids: string[]) => sources.filter((source) => ids.includes(source.id))
    put(base, place)
    put(base + '/comparisons', { comparisons, sources: resolve([...comparisons.air, ...comparisons.ground]) })
    for (const model of place.models)
      put(base + '/models/' + model.id, { model, sources: resolve(model.references) })
    for (const moment of moments) {
      put(base + '/years/' + moment.year, { moment, sources: resolve(moment.images) })
    }
    return {
      id,
      title,
      district,
      anchor,
      crs,
      years: moments.map((m) => m.year),
      modelYears: place.models.map((m) => m.year),
    }
  })
  put('places', index)
  return entries as ReadonlyMap<string, string>
}
