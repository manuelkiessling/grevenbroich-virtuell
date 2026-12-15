/** World data stays independent of cameras, rendering, and the compressed layout. */
export type Origin =
  | { kind: 'study'; note: string }
  | { kind: 'source'; url: string; license: string; asOf: string; locator: string }

export interface Period {
  from?: number
  until?: number
}
export interface Place {
  id: string
  title: string
  origin: Origin
  period?: Period
  /** Optional projected E/N anchor in ETRS89 / UTM 32N (metres). */
  anchor?: [number, number]
  unitsPerMetre?: number
  /** Artist's layout, in model units. X east, Y up, Z south. */
  offset: [number, number, number]
}

export function visibleAt({ from, until }: Period, year: number) {
  return (from === undefined || from <= year) && (until === undefined || year < until)
}

/** The layout offset never changes a source coordinate. */
export function toModel(plate: Place, east: number, north: number, unitsPerMetre: number) {
  if (!plate.anchor || !(unitsPerMetre > 0)) throw new Error('Verortung oder Maßstab fehlt')
  const [x, y, z] = plate.offset
  return [x + (east - plate.anchor[0]) * unitsPerMetre, y, z - (north - plate.anchor[1]) * unitsPerMetre]
}

export const study: Place = {
  id: 'erft-01',
  title: 'An der Erft',
  offset: [0, 0, 0],
  origin: {
    kind: 'study',
    note: 'Haus, Brücke und Ufer sind frei gestaltet. Die Szene zeigt keinen bestimmten Ort und keinen historischen Zustand.',
  },
}

export const schlossMap = {
  bounds: [331044, 5662104, 331194, 5662224],
  width: 1100,
  height: 880,
} as const

export const schloss = {
  id: 'altes-schloss',
  title: 'Altes Schloss',
  anchor: [331117, 5662166],
  unitsPerMetre: 1 / 8,
  offset: [0, 0, 0],
  origin: {
    kind: 'source',
    url: 'https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/LoD2_32_331_5662_1_NW.gml',
    asOf: '2026-05-26',
    locator: 'LoD2 32 331 5662 · DENW32AL0000rrif, DENW32AL0000rrid, DENW32AL0000rrig, DENW32AL0000rriB',
    license: 'Geobasis NRW · dl-de/zero-2-0',
  },
} satisfies Place
