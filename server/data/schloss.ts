import { schloss, schlossMap } from '../../src/world/plate.ts'
import type { PlaceDetails, Source, Moment } from '../../src/domain/catalog.ts'

const zero = {
  credit: 'Geobasis NRW',
  license: 'DL-DE Zero 2.0',
  terms: 'https://www.govdata.de/dl-de/zero-2-0',
}
const mfsg = {
  credit: 'MFSG',
  license: 'CC BY-SA 3.0',
  terms: 'https://creativecommons.org/licenses/by-sa/3.0/deed.de',
}
const flights = [
  '1954-04-11',
  '1968',
  '1975-06-07',
  '1978-10-11',
  '1984-06-19',
  '1990-05-05',
  '1998-08-07',
  '2003-07-14',
  '2007-08-06',
  '2010-06-05',
  '2013-07-07',
  '2016-05-08',
  '2019-02-24',
  '2021-02-25',
  '2023-06-01',
  '2025-04-06',
]
function orthophoto(date: string): Source {
  const year = Number(date.slice(0, 4))
  const service = year === 2025 ? 'dop' : 'hist_dop'
  const layer = year === 2025 ? 'nw_dop_rgb' : 'nw_hist_dop_' + year
  const { width, height, bounds } = schlossMap
  const url =
    'https://www.wms.nrw.de/geobasis/wms_nw_' +
    service +
    '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=' +
    layer +
    '&STYLES=&CRS=EPSG:25832&BBOX=' +
    bounds.join(',') +
    '&WIDTH=' +
    width +
    '&HEIGHT=' +
    height +
    '&FORMAT=image/jpeg'
  const legacy = {
    credit: 'Geobasis NRW, Urheber Hansa Luftbild AG, Eigentümer Landesarchiv NRW, Bestand RW 0230',
    license: 'DL-DE BY 2.0',
    terms: 'https://www.govdata.de/dl-de/by-2-0',
  }
  return {
    id: 'dop-' + year,
    kind: 'orthophoto',
    date,
    title: 'Luftbild des Schlossplatzes',
    url,
    file: 'schloss/' + ([1954, 1984, 1998, 2025].includes(year) ? '' : 'epochen/') + 'luft-' + year + '.jpg',
    ...(year < 1970 ? legacy : zero),
  }
}

function photo(
  id: string,
  title: string,
  file: string,
  name: string,
  date = '2008-09-14',
  rights: Pick<Source, 'credit' | 'license' | 'terms'> = mfsg,
): Source {
  return {
    id,
    title,
    kind: 'photo',
    date,
    file: 'schloss/' + file + '.webp',
    url: 'https://commons.wikimedia.org/wiki/File:' + name + '.jpg',
    ...rights,
  }
}
const sources: Source[] = [
  {
    id: 'lod2',
    kind: 'elevation',
    date: schloss.origin.asOf,
    title: 'LoD2 · ' + schloss.origin.locator,
    url: schloss.origin.url,
    ...zero,
  },
  photo('archive', 'Süd- und Ostseite', 'giebel-1909', '5722433.Erwin_Quedenfeldt', '1909', {
    credit: 'Erwin Quedenfeldt, ULB Düsseldorf, Nr. 5722433',
    license: 'gemeinfrei',
  }),
  photo('south', 'Südwestgiebel', 'giebel-2008', 'AltesSchlossGrevenbroichPalasSW'),
  photo('court', 'Nordfassade des Palas', 'epochen/hof', 'AltesSchlossGrevenbroichPalasN'),
  photo('west', 'Nordwestflügel', 'epochen/west', 'AltesSchlossGrevenbroichNWAnbau'),
  photo('annex', 'Fachwerkanbau', 'epochen/fachwerk', 'AltesSchlossGrevenbroichNordanbau'),
  photo('annex06', 'Fachwerkanbau', 'epochen/fachwerk06', 'Grevenbroich_Am_alten_Schloss', '2006-07', {
    credit: 'Kateer',
    license: 'Namensnennung',
  }),
  photo('tower', 'Hof und Treppenturm', 'epochen/turm', '23_Altes_Schloss_(Grevenbroich)_v2', '2012–2013', {
    credit: 'Foto: Käthe und Bernd Limburg, www.limburg-bernd.de · Ausschnitt Sir Gawain',
    license: 'CC BY-SA 3.0 DE',
    terms: 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.de',
  }),
  ...flights.map(orthophoto),
]
// Only include directly dated records. The tower photograph is dated
// to an interval and remains a reference for the model.
const moments: Moment[] = [
  ...new Set(
    sources.filter((s) => s.file && /^\d{4}(?:-|$)/.test(s.date)).map((s) => Number(s.date.slice(0, 4))),
  ),
]
  .sort((a, b) => a - b)
  .map((year) => ({
    year,
    images: sources.filter((s) => s.file && s.date.startsWith(String(year))).map((s) => s.id),
  }))

export const castle: PlaceDetails = {
  id: schloss.id,
  title: schloss.title,
  district: 'Stadtmitte · Schlossplatz',
  anchor: schloss.anchor,
  crs: 'EPSG:25832',
  map: schlossMap,
  sources,
  moments,
  models: [
    {
      id: 'palas',
      title: 'Palas',
      year: 1909,
      references: ['lod2', 'archive', 'dop-1954'],
      provenance: 'Nach dem Giebelfoto von 1909 · Rückseite geschätzt',
      note: 'Der Palas ist nach dem Foto von Erwin Quedenfeldt modelliert. Der Grundriss stammt aus dem heutigen Gebäudemodell. Fenster auf der abgewandten Seite, Farbgebung und Freiflächen sind Annahmen. Frühere Anbauten fehlen.',
    },
    {
      id: 'castle',
      title: 'Ensemble',
      year: 2025,
      references: ['lod2', 'south', 'court', 'tower', 'annex', 'west', 'dop-2025'],
      provenance: 'Heutiger Baukörper · Fassaden nach Fotos von 2008–2013',
      note: 'Die Grundrisse folgen dem vereinfachten Gebäudemodell von Geobasis NRW. Fenster, Läden, Friese, Dächer und Anbauten sind anhand der Fotos modelliert. Maße und verdeckte Bauteile sind angenähert, der Platz ist frei gestaltet.',
    },
  ],
  comparisons: { ground: ['archive', 'south'], air: ['dop-1954', 'dop-1984', 'dop-1998', 'dop-2025'] },
}
