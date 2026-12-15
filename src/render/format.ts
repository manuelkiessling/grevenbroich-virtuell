/** A single interleaved draw per plate. Vertex = xyz, lightmap uv, paper rgb, grain uv. */
export const STRIDE = 10
export interface Batch {
  vertices: Float32Array
  light: HTMLImageElement
  detail: number
}
export interface Frame {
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
