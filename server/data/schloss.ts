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
  {
    id: 'scan',
    kind: 'mesh',
    date: '2025-04-06',
    title: '3D-Mesh · DD1442T23',
    url: 'https://www.gis.nrw.de/geobasis/3D_mesh/SceneServer',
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
function moment(year: number): Moment {
  if (year === 2025)
    return {
      year,
      kind: 'survey',
      aerial: 'dop-2025',
      mesh: 'scan',
      note: 'Das 3D-Mesh entstand aus dem Bildflug vom 6. April 2025. Die Umgebung ist ein ebenes Luftbild. Fassaden und Vegetation zeigen stellenweise Unschärfen der Luftbildauswertung.',
      provenance: '6. April 2025 · 3D-Mesh von Geobasis NRW',
      parts: [17456902, 17456677, 17456709, 17456722, 17456876].map((id) => ({
        geometry: 'schloss/mesh/' + id + '.bin',
        texture: 'schloss/mesh/' + id + '.jpg',
      })),
    }
  if (year <= 1954)
    return {
      year,
      kind: 'reconstruction',
      aerial: 'dop-1954',
      geometry: 'lod2',
      footprint: 'palas',
      south: 'archive',
      note: 'Der Palas steht ohne die späteren Westflügel. Das Foto von 1909 zeigt den Südwestgiebel und einen Teil der Seitenwand. Die Rückseite ist ergänzt. Für 1909 und 1954 werden dieselbe vereinfachte Geometrie und das Luftbild von 1954 verwendet. Frühere Anbauten fehlen.',
      provenance: 'Giebelfoto 1909 · Luftbild 1954 · Rückseite geschätzt',
    }
  const flight = year === 2006 || year === 2008 ? 2007 : year
  return {
    year,
    kind: 'reconstruction',
    aerial: 'dop-' + flight,
    geometry: 'lod2',
    footprint: 'complex',
    south: 'south',
    additions: { court: 'court', west: 'west', annex: year === 2006 ? 'annex06' : 'annex', tower: 'tower' },
    note: 'Das Luftbild liefert die Umgebung und Dachflächen. Die heutigen Baukörper sind eine Näherung. Fassaden nutzen Aufnahmen aus mehreren Jahren. Verdeckte Flächen sind mit sichtbaren Wandabschnitten ergänzt. Die Graustufen folgen dem Bildmaterial.',
    provenance:
      'Luftbild ' +
      flight +
      ' · Fassaden aus Fotos von ' +
      (year === 2006 ? '2006–2013' : '2008–2013') +
      ' ergänzt',
  }
}
const moments = [1909, 2006, 2008, ...flights.map((d) => Number(d.slice(0, 4)))]
  .sort((a, b) => a - b)
  .map(moment)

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
      years: [1909, 1954],
      references: ['lod2', 'archive', 'dop-1954'],
      provenance: 'Nach dem Giebelfoto von 1909 · Rückseite geschätzt',
      note: 'Der Palas ist nach dem Foto von Erwin Quedenfeldt modelliert. Der Grundriss stammt aus dem heutigen Gebäudemodell. Fenster auf der abgewandten Seite, Farbgebung und Freiflächen sind Annahmen. Frühere Anbauten fehlen. Für 1909 und 1954 zeigen wir dasselbe Modell.',
    },
    {
      id: 'castle',
      title: 'Ensemble',
      year: 2025,
      years: moments.filter((m) => m.year > 1954).map((m) => m.year),
      references: ['lod2', 'south', 'court', 'tower', 'annex', 'west', 'dop-2025'],
      provenance: 'Heutiger Baukörper · Fassaden nach Fotos von 2008–2013',
      note: 'Die Grundrisse folgen dem vereinfachten Gebäudemodell von Geobasis NRW. Fenster, Läden, Friese, Dächer und Anbauten sind anhand der Fotos modelliert. Maße und verdeckte Bauteile sind angenähert, der Platz ist frei gestaltet. Die jüngeren Vergleichsjahre teilen sich dieses Modell. Veränderungen zwischen diesen Jahren sind nur in der Fotoansicht erkennbar.',
    },
  ],
  comparisons: { ground: ['archive', 'south'], air: ['dop-1954', 'dop-1984', 'dop-1998', 'dop-2025'] },
}
