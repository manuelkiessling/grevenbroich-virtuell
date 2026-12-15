import { references, type PlaceDetails } from '../src/domain/catalog.ts'

type CheckFile = (path: string) => boolean
function ensure(ok: unknown, issue: string): asserts ok {
  if (!ok) throw new Error(issue)
}

function validate(place: PlaceDetails, exists: CheckFile) {
  const check = (path: string) => {
    ensure(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(bin|jpg|webp)$/.test(path), 'Ungültiger lokaler Pfad ' + path)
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
    ensure(m.note.trim() && m.provenance.trim(), 'Herkunft fehlt')
    for (const id of references(m)) ensure(sources.has(id), 'Unbekannte Quelle ' + id)
    const flight = sources.get(m.aerial)!
    ensure(flight.kind === 'orthophoto', 'Kein Luftbild')
    if (m.kind === 'survey') {
      const mesh = sources.get(m.mesh)!
      ensure(
        mesh.kind === 'mesh' && mesh.date === flight.date && mesh.date.startsWith(String(m.year)),
        '3D-Aufnahme und Bildflug stimmen nicht überein',
      )
      ensure(m.parts.length > 0, 'Leeres 3D-Mesh')
      for (const part of m.parts) {
        check(part.texture)
        check(part.geometry)
      }
    } else {
      ensure(sources.get(m.geometry)?.kind === 'elevation', 'Grundriss fehlt')
      ensure((m.footprint === 'complex') === !!m.additions, 'Gebäudeteile passen nicht zur Epoche')
      for (const id of [m.south, ...Object.values(m.additions ?? {})])
        ensure(sources.get(id)?.kind === 'photo', 'Fassadenfoto fehlt')
    }
  }
  const assigned = new Set<number>()
  const models = new Set<string>()
  for (const model of place.models) {
    ensure(/^[a-z0-9-]+$/.test(model.id) && !models.has(model.id), 'Ungültiges Detailmodell')
    models.add(model.id)
    ensure(model.title.trim() && model.provenance.trim() && model.note.trim(), 'Modellbeschreibung fehlt')
    ensure(model.years.includes(model.year), 'Referenzjahr fehlt')
    for (const year of model.years) {
      ensure(place.moments.some((m) => m.year === year) && !assigned.has(year), 'Ungültiges Vergleichsjahr')
      assigned.add(year)
    }
    const refs = model.references.map((id) => sources.get(id))
    ensure(
      refs.every(Boolean) &&
        refs.some((s) => s?.kind === 'elevation') &&
        refs.some((s) => s?.kind === 'photo'),
      'Modellquellen fehlen',
    )
  }
  ensure(!models.size || assigned.size === place.moments.length, 'Vergleichsjahre unvollständig')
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
      put(base + '/years/' + moment.year, { moment, sources: resolve(references(moment)) })
    }
    return { id, title, district, anchor, crs, years: moments.map((m) => m.year) }
  })
  put('places', index)
  return entries as ReadonlyMap<string, string>
}
