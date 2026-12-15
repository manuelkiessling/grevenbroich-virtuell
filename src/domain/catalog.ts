/** Shared wire contract for /api/v1. All local paths are relative to the app root. */
export interface Source {
  id: string
  kind: 'elevation' | 'orthophoto' | 'photo' | 'mesh'
  date: string
  title: string
  url: string
  credit: string
  license: string
  terms?: string
  file?: string
}
export type Moment = {
  year: number
  aerial: string
  note: string
  provenance: string
} & (
  | { kind: 'survey'; mesh: string; parts: { texture: string; geometry: string }[] }
  | {
      kind: 'reconstruction'
      geometry: string
      footprint: 'palas' | 'complex'
      south: string
      additions?: { court: string; west: string; annex: string; tower: string }
    }
)
export interface BuildingModel {
  id: string
  title: string
  year: number
  years: number[]
  references: string[]
  provenance: string
  note: string
}
export interface PlaceDetails {
  id: string
  title: string
  district: string
  crs: 'EPSG:25832'
  anchor: readonly [number, number]
  map: { bounds: readonly [number, number, number, number]; width: number; height: number }
  sources: Source[]
  moments: Moment[]
  models: BuildingModel[]
  comparisons: { ground: string[]; air: string[] }
}
export function imageFor(place: PlaceDetails, id: string) {
  const found = place.sources.find((s) => s.id === id)
  if (!found?.file) throw Error('Aufnahme fehlt: ' + id)
  return found.file
}
export function references(moment: Moment) {
  return moment.kind === 'survey'
    ? [moment.mesh, moment.aerial]
    : [moment.geometry, moment.aerial, moment.south, ...Object.values(moment.additions ?? {})]
}
