// Fixed order on disk. Mesh starts with an aligned, length-prefixed part directory.
// Metres per repeat are also used for software texture filtering.
export const materials = {
  solid: 0,
  brick: 4,
  slate: 4,
  tile: 4,
  stone: 3,
  wood: 2,
  glass: 8,
  paving: 5,
  grass: 6,
  canopy: 4,
} as const
export type Material = keyof typeof materials
export const batches = Object.keys(materials) as Material[]
export const positionScale = 256,
  atlasScale = 32767,
  repeatScale = 1024,
  stride = 7
