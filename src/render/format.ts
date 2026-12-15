import type { Tile } from '../world/grid.ts'
/** Interleaved mesh with the last six vertices reserved for the floor. Vertex = xyz, lightmap uv, paper rgb, grain uv. */
export const STRIDE = 10
export interface Batch {
  unique?: boolean
  vertices: Float32Array
  light: HTMLImageElement
  detail: number
}
export interface Frame {
  moving?: boolean
  tiles: Tile[]
  right: [number, number, number]
  up: [number, number, number]
  eye: [number, number, number]
  origin: [number, number, number]
  pixels: number
}
export interface Renderer {
  name: string
  render(batch: Batch, frame: Frame, width: number, height: number): void
  dispose(): void
}
