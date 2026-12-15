import { clamp, cross, dot, minus, type Point } from '../math.ts'
import type { Frame } from './format.ts'
export interface Camera {
  yaw: number
  elevation: number
  zoom: number
  origin: Point
}

export const home = (): Camera => ({ yaw: 0.51, elevation: 0.553, zoom: 1, origin: [0, 0.54, 0] })

export function frame(camera: Camera, width: number, height: number): Frame {
  const { yaw: a, elevation: b, origin, zoom } = camera
  const right: Point = [Math.cos(a), 0, -Math.sin(a)]
  const eye: Point = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]
  const pixels = zoom * Math.min(width / 13.6, height / 9.48)
  return { right, eye, up: cross(eye, right), origin, pixels }
}
export function move(camera: Camera, dx: number, dy: number, w: number, h: number) {
  const { pixels, right, up } = frame(camera, w, h)
  const [x, y, z] = camera.origin
  const dist = dy / pixels / Math.sin(camera.elevation) ** 2
  camera.origin = [
    clamp(x - (right[0] * dx) / pixels + up[0] * dist, -5, 5),
    y,
    clamp(z - (right[2] * dx) / pixels + up[2] * dist, -3.6, 3.6),
  ]
}
export function project(f: Frame, p: Point) {
  const rel = minus(p, f.origin)
  return [dot(f.right, rel) * f.pixels, -dot(f.up, rel) * f.pixels, dot(f.eye, rel)]
}
/** Hysteresis prevents rapid replacements while hovering around a threshold. */
export function detailFor(pixels: number, previous: number = -1) {
  if (pixels < (previous === 0 ? 27 : 21)) return 0
  if (pixels < (previous === 2 ? 43 : 50)) return 1
  return 2
}
