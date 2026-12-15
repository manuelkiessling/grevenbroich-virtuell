import { clamp, cross, dot, minus, type Point } from '../math.ts'
import { schloss, schlossMap, toModel, type Place } from '../world/plate.ts'
import { centre, stepX, stepZ, reference } from '../world/grid.ts'
import type { Frame } from './format.ts'
export interface Camera {
  place?: Place
  single?: boolean
  yaw: number
  elevation: number
  zoom: number
  origin: Point
}

export const home = (): Camera => ({
  yaw: 0.51,
  elevation: 0.553,
  single: true,
  zoom: 1,
  origin: [0, 0.54, 0],
})

export const views: Record<string, () => Camera> = {
  [schloss.title]: () => ({
    ...home(),
    place: schloss,
    yaw: -0.43,
    elevation: 0.52,
    zoom: 1.04,
    origin: [0, 0.56, 0],
  }),
  Südwestgiebel: () => ({
    ...home(),
    place: schloss,
    yaw: -0.58,
    elevation: 0.14,
    zoom: 2.86,
    origin: [-2.08, 1.22, 2.1],
  }),
  Schlosshof: () => ({
    ...home(),
    place: schloss,
    yaw: -2.89,
    elevation: 0.55,
    zoom: 1.56,
    origin: [-0.1, 1.1, -0.03],
  }),
  Papierstadt: () => ({ ...home(), single: false, zoom: 0.33, elevation: 0.64 }),
  'Alle 1.000 Platten': () => ({
    ...home(),
    single: false,
    zoom: 0.0264,
    yaw: 0.18,
    elevation: 0.78,
    origin: [...centre],
  }),
  'An der Erft': home,
  'Das Papierhaus': () => ({
    single: true,
    yaw: 0.165,
    elevation: 0.369,
    zoom: 2.01,
    origin: [-1.52, 1.31, -0.87],
  }),
  'Auf der Brücke': () => ({
    single: true,
    yaw: 0.314,
    elevation: 0.403,
    zoom: 2.98,
    origin: [2.38, 0.21, 0.507],
  }),
  'Das Papierboot': () => ({
    single: true,
    yaw: 0.55,
    elevation: 0.356,
    zoom: 5.22,
    origin: [1.725, 0.055, 2.267],
  }),
}

export function frame(camera: Camera, width: number, height: number): Frame {
  const { yaw: a, elevation: b, origin, zoom } = camera
  const right: Point = [Math.cos(a), 0, -Math.sin(a)]
  const eye: Point = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]
  const pixels = zoom * Math.min(width / 13.6, height / 9.48)
  return { right, eye, up: cross(eye, right), origin, pixels, tiles: [] }
}
// Project the real plate onto the exact pixel grid of the orthophotos.
// No camera offsets or manual alignment to individual years.
export function schlossPlan(): Frame {
  const [west, south, east, north] = schlossMap.bounds
  const [x, y, z] = toModel(schloss, (west + east) / 2, (south + north) / 2, schloss.unitsPerMetre)
  return {
    right: [1, 0, 0],
    up: [0, 0, -1],
    eye: [0, 1, 0],
    origin: [x, y, z],
    pixels: schlossMap.width / ((east - west) * schloss.unitsPerMetre),
    tiles: [reference],
  }
}

export function move(camera: Camera, dx: number, dy: number, w: number, h: number) {
  const { pixels, right, up } = frame(camera, w, h)
  const [x, y, z] = camera.origin
  const rangeX = camera.single ? 5 : 15.5 * stepX,
    rangeZ = camera.single ? 3.6 : 15.5 * stepZ
  const cx = camera.single ? 0 : centre[0],
    cz = camera.single ? 0 : centre[2]
  const dist = dy / pixels / Math.sin(camera.elevation) ** 2
  camera.origin = [
    clamp(x - (right[0] * dx) / pixels + up[0] * dist, cx - rangeX, cx + rangeX),
    y,
    clamp(z - (right[2] * dx) / pixels + up[2] * dist, cz - rangeZ, cz + rangeZ),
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
