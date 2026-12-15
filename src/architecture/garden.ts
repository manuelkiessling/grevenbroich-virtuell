import { cross, minus, mul, plus, random, unit, type Point } from '../math.ts'
import { at, Site, up } from './structure.ts'
import { local } from '../world/rings.ts'

// A tree consists of tapered branch forks and spatially distributed sprays of
// leaves. The same geometry casts shadows on the paving, buildings and itself.
export function garden(site: Site, early: boolean) {
  const rng = random(249)
  const circle = (angle: number, r: number, y: number): Point => [r * Math.cos(angle), y, r * Math.sin(angle)]
  function tree(east: number, south: number, h: number, tint: 'leaf' | 'linden' | 'beech' = 'leaf') {
    const base = at(local([east, south]), -0.11)
    site.element('tree', base, () => {
      const fork = plus(base, [0.07 * h * rng(), h * 0.38, 0.026 * h])
      site.pipe('bark', base, fork, h * 0.019, 6)
      for (let i = 0; i < 8; i++) {
        const angle = i * 2.399 + 2 * rng()
        const end = plus(
          fork,
          circle(angle, h * (i < 6 ? 0.175 : 0.069), h * (i < 6 ? 0.13 + 0.15 * rng() : 0.37)),
        )
        site.pipe('bark', plus(base, mul(minus(fork, base), 0.75 + rng() * 0.25)), end, h * 0.008, 4)
        for (let j = 0; j < 6; j++) {
          const a = j * 2.399 + rng()
          const distance = (0.03 + 0.111 * rng()) * h
          const center = plus(end, circle(a, distance, (rng() - 0.34) * 0.21 * h))
          // Oblique cards keep the crown full from above and from the street.
          const radius = (0.123 + rng() * 0.095) * h
          const slope = rng() * 1.45
          const normal = circle(a, Math.cos(slope), Math.sin(slope))
          const right = mul(unit(cross(up, normal)), radius)
          const vertical = cross(normal, right)
          const point = (x: number, y: number) => plus(plus(center, mul(right, x)), mul(vertical, y))
          site.patch(
            tint,
            [point(-1, -1), point(1, -1), point(1, 1), point(-1, 1)],
            unit(right),
            unit(vertical),
            0.11,
          )
        }
      }
    })
  }
  for (const [x, z, h] of [
    [-51, 7, 13],
    [-47, -6, 16],
    [-36, -14, 12],
    [-28, -19, 11],
    [-16, -26, 15],
    [0, -30, 10],
    [12, -24, 14],
    [23, -27, 13],
    [37, -11, 15],
    [38, -2, 9],
    [39, 13, 16],
    [36, 22, 12],
    [22, 30, 11],
    [19, 41, 12],
    [12, 53, 14],
    [-4, 62, 12],
    [-20, 65, 13],
    [-34, 58, 8],
    [-58, 36, 9],
    [-55, 27, 11],
    [-62, 21, 15],
    [-68, -3, 10],
    [46, 31, 12],
    [44, -13, 14],
    [28, -18, 10],
    [4, -33, 12],
    [31, -19, 10],
    [15, -28, 13],
    [27, -5, 9],
    [18, -29, 11],
    [-49, 1, 10],
    [-43, -12, 9],
    [-8, -24, 13],
    [28, 22, 10],
    [25, 39, 9],
    [42, 7, 13],
  ])
    tree(x, z, h, rng() < 0.45 ? 'linden' : 'leaf')
  if (early) {
    tree(-20, 4, 11, 'linden')
    tree(4, 17, 8)
    tree(-45, 29, 9)
  } else {
    tree(-19, -1, 7, 'beech')
    tree(-3, -11, 8, 'linden')
    tree(9, 21, 8)
    tree(14, 17, 7, 'linden')
    tree(-32, 47, 5)
  }
}
