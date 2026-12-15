import type { Point } from '../math.ts'
import type { Paper } from './paper.ts'

const zBridge = 0.51
function river(z: number) {
  return 2.34 - 0.18 * z + 0.22 * Math.sin(1.33 * z)
}
const width = (z: number) => 0.856 + 0.127 * Math.sin(1.55 * z - 1)
const sand = 'e9c78e'

export function landscape(p: Paper) {
  const n = [4, 8, 12][p.detail]
  p.box('5fb6ba', 0, -0.441, 0, 10, 0.302, 7.2, 'bf915d')
  for (const s of [-1, 1]) {
    const bank = (z: number, y: number): Point => [river(z) + s * width(z), y, z]
    const x = 5 * s
    for (let i = 0; i < n; i++) {
      const a = s * (i / n - 0.5) * 7.2,
        b = s * ((i + 1) / n - 0.5) * 7.2
      p.sheet('adc266', [bank(a, 0), bank(b, 0), [x, 0, b], [x, 0, a]], false)
      p.sheet('8eaa4d', [bank(a, 0), bank(b, 0), bank(b, -0.14), bank(a, -0.14)])
    }
    for (const z of [-3.6, 3.6]) p.sheet('92a950', [bank(z, 0), bank(z, -0.14), [x, -0.14, z], [x, 0, z]])
    p.sheet('92a950', [
      [x, 0, -3.6],
      [x, -0.14, -3.6],
      [x, -0.14, 3.6],
      [x, 0, 3.6],
    ])
    const route =
      s < 0
        ? [
            [-5, 1.729],
            [-1.51, 1.13],
            [1.339, zBridge],
          ]
        : [
            [3.28, zBridge],
            [5, -0.05],
          ]
    for (let i = 1; i < route.length; i++) {
      const [a, u] = route[i - 1],
        [b, v] = route[i]
      p.sheet(
        sand,
        [
          [a, 0.005, u - 0.4],
          [a, 0.005, u + 0.4],
          [b, 0.005, v + 0.4],
          [b, 0.005, v - 0.4],
        ],
        false,
      )
    }
  }
  p.panel(sand, [-1.52, 0.007, 0.492], [0.764, 0, 0], [0, 0, -0.79])
  if (p.detail)
    for (const [x, z, l] of [
      [1.958, 1.416, 0.41],
      [2.248, 2.367, 0.57],
      [2.658, -0.827, 0.604],
      [3.067, -2.667, 0.48],
      [3.196, -2.788, 0.316],
    ]) {
      p.sheet('a8d7c6', [
        [x, -0.131, z],
        [x + 0.035, -0.131, z],
        [x + 0.12, -0.131, z - l],
      ])
    }
}

export function bridge(p: Paper) {
  const x = river(zBridge)
  const point = (t: number, s: number, h = 0): Point => [
    x + t * 1.22,
    0.013 + Math.min(1, 1.5 * (1 - Math.abs(t))) * 0.216 + h,
    zBridge + s,
  ]
  for (let i = 0; i < 3; i++) {
    const a = (2 * i) / 3 - 1,
      b = (2 * (i + 1)) / 3 - 1
    p.sheet('c87e49', [point(a, -0.48), point(a, 0.48), point(b, 0.48), point(b, -0.48)])
    for (const s of [-0.47, 0.47]) {
      p.sheet('b5452e', [point(a, s, 0.311), point(b, s, 0.311), point(b, s, 0.414), point(a, s, 0.414)])
      if (p.detail) p.sheet('964731', [point(a, s), point(b, s), point(b, s, 0.067), point(a, s, 0.067)])
    }
  }
  for (const t of p.detail ? [-1, -1 / 3, 1 / 3, 1] : [-1, 1])
    for (const s of [-0.47, 0.47]) {
      const [a, y, z] = point(t, s)
      p.panel('b5452e', [a, y + 0.209, z + Math.sign(s) * 0.003], [0.086, 0, 0], [0, 0.466, 0])
    }
}

export function boat(p: Paper) {
  const point = (x: number, y: number, z: number): Point => [
    1.735 + x * 0.862 + z * 0.51,
    y,
    2.33 - x * 0.51 + z * 0.862,
  ]
  const peak = point(0, 0.344, 0)
  for (const s of [-1, 1]) {
    const top = point(0, 0.024, s * 0.247),
      bottom = point(0, -0.146, s * 0.163)
    for (const q of [-1, 1]) {
      const end = point(q * 0.578, 0.129, 0),
        keel = point(q * 0.279, -0.145, 0)
      p.sheet('fff3d4', [top, keel, bottom])
      p.sheet('fff9e6', [peak, keel, bottom])
      p.sheet('f8e0b3', [top, end, keel])
    }
  }
}
