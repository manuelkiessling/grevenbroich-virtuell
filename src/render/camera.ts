import { panGround, approachFactor } from '../navigation.ts'
import { clamp, cross, dot, minus, type Point } from '../math.ts'
import { city, schloss, schlossMap, toModel } from '../world/plate.ts'
import type { Frame } from './format.ts'
export interface Camera {
  yaw: number
  elevation: number
  zoom: number
  origin: Point
}

export function location(east: number, north: number, h = 6): Point {
  const [x, , z] = toModel(schloss, east, north, schloss.unitsPerMetre)
  return [x, h * schloss.unitsPerMetre, z]
}
const [w, s, e, n] = city.bounds
export const home = (): Camera => ({
  yaw: -0.32,
  elevation: 0.685,
  zoom: 0.066,
  origin: location((w + e) / 2, (s + n) / 2),
})
export const views: Record<string, () => Camera> = {
  [city.title]: home,
  Marktplatz: () => ({ yaw: -0.68, elevation: 0.57, zoom: 0.46, origin: location(331200, 5662463, 14) }),
  Bahnhof: () => ({ yaw: 1.04, elevation: 0.54, zoom: 0.39, origin: location(330576, 5662960) }),
  Stadtpark: () => ({ yaw: -0.49, elevation: 0.72, zoom: 0.32, origin: location(331068, 5662710) }),
  Erftufer: () => ({ yaw: -0.86, elevation: 0.32, zoom: 0.615, origin: location(331112, 5662227, 5) }),
  Schlossstadion: () => ({ yaw: -0.51, elevation: 0.8, zoom: 0.37, origin: location(331100, 5662040) }),
  [schloss.title]: () => ({
    ...home(),
    yaw: -0.43,
    elevation: 0.52,
    zoom: 1.04,
    origin: [0, 0.56, 0],
  }),
  Südwestgiebel: () => ({
    ...home(),
    yaw: -0.58,
    elevation: 0.14,
    zoom: 2.86,
    origin: [-2.08, 1.22, 2.1],
  }),
  Schlosshof: () => ({
    ...home(),
    yaw: -2.89,
    elevation: 0.55,
    zoom: 1.56,
    origin: [-0.1, 1.1, -0.03],
  }),
}

export function frame(camera: Camera, width: number, height: number): Frame {
  const { yaw: a, elevation: b, origin, zoom } = camera
  const right: Point = [Math.cos(a), 0, -Math.sin(a)]
  const eye: Point = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]
  const pixels = zoom * Math.min(width / 13.6, height / 9.48)
  return { right, eye, up: cross(eye, right), origin, pixels }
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
  }
}

const [minX, , minZ] = location(w, n)
const [maxX, , maxZ] = location(e, s)
export function travel(camera: Camera, right: number, forward: number, w: number, h: number) {
  // With the orthographic miniature, zoom represents inverse viewing distance.
  // Keep the pivot on the sight line even in a vertical view.
  if (right) move(camera, -right, 0, w, h)
  camera.zoom = clamp(camera.zoom * approachFactor(forward), 0.045, 4)
}
export function move(camera: Camera, dx: number, dy: number, w: number, h: number) {
  // For a drag, compensate foreshortening so the ground follows the pointer.
  const { pixels } = frame(camera, w, h)
  camera.origin = panGround(
    camera.origin,
    camera.yaw,
    -dx / pixels,
    dy / (pixels * Math.sin(camera.elevation)),
    [minX, minZ, maxX, maxZ],
  )
}
export function project(f: Frame, p: Point) {
  const rel = minus(p, f.origin)
  return [dot(f.right, rel) * f.pixels, -dot(f.up, rel) * f.pixels, dot(f.eye, rel)]
}
