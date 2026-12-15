import type { Point } from '../math.ts'

// Model semantics only. Geometry producers never need to know about animation.
// The local anchor identifies repeated fittings within the same building.
export const kinds = ['wall', 'roof', 'window', 'shutter', 'door', 'chimney', 'tree', 'furniture'] as const
export type Kind = (typeof kinds)[number]
export interface Part {
  owner: string
  kind: Kind
  anchor?: Point
  // Horizontal facing for reveals, signed hinge direction for shutters.
  facing?: number
}
export type Range = { part: Part | undefined; start: number; end: number }
export type Directory = {
  parts: Part[]
  // Pairs of part index and vertex count per material. -1 denotes terrain.
  spans: number[][]
}
