import { garden } from './garden.ts'
import { type Plan, local } from '../world/rings.ts'
import { type Finish, Site, at, up, xAxis, zAxis, Wall } from './structure.ts'
import { plus, type Point } from '../math.ts'

function lamp(site: Site, q: Plan) {
  const rod = (a: number, b: number, r: number) => site.pipe('iron', at(q, a), at(q, b), r, 8)
  rod(0, 0.35, 0.21)
  rod(0.32, 1.3, 0.12)
  rod(1.3, 4.14, 0.066)
  for (const y of [0.35, 1.27, 3.54, 4.06]) rod(y, y + 0.07, 0.142)
  const tip = (x: number, y: number): Point => plus(at(q, y), [x, 0, 0])
  site.pipe('iron', tip(-0.64, 3.67), tip(0.64, 3.67), 0.046)
  for (const x of [-0.57, 0.57]) {
    site.pipe('iron', tip(0, 3.22), tip(x, 3.72), 0.034)
    site.pipe('iron', tip(x, 3.68), tip(x, 3.84), 0.127)
    const ring = (angle: number, y: number, r: number) =>
      plus(tip(x, y), [Math.cos(angle) * r, 0, Math.sin(angle) * r])
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        b = ((i + 1) * Math.PI) / 3
      site.patch(
        'mortar',
        [ring(a, 3.84, 0.17), ring(b, 3.84, 0.17), ring(b, 4.31, 0.27), ring(a, 4.31, 0.27)],
        xAxis,
        up,
      )
      site.pipe('iron', ring(a, 3.84, 0.17), ring(a, 4.31, 0.27), 0.017, 4)
      site.patch('iron', [ring(a, 4.31, 0.31), ring(b, 4.31, 0.31), tip(x, 4.55)])
    }
    site.pipe('iron', tip(x, 4.5), tip(x, 4.65), 0.027)
  }
}

export function grounds(site: Site, early: boolean) {
  // Separate low-density light charts keep the lawns inexpensive even at street scale.
  for (let i = -3; i < 3; i++)
    for (let j = -3; j < 3; j++)
      site.patch(
        'lawn',
        [
          [i * 23, -0.09, j * 23],
          [(i + 1) * 23, -0.09, j * 23],
          [(i + 1) * 23, -0.09, (j + 1) * 23],
          [i * 23, -0.09, (j + 1) * 23],
        ],
        xAxis,
        zAxis,
        0.11,
      )
  function area(f: Finish, y: number, corners: Plan[]) {
    site.patch(
      f,
      corners.map((q) => at(local(q), y)),
      xAxis,
      zAxis,
      0.42,
    )
  }
  area(early ? 'gravel' : 'paving', -0.04, [
    [-46, 12],
    [12, -34],
    [40, -9],
    [-30, 32],
  ])
  area('gravel', -0.051, [
    [-74, 32],
    [-15, -14],
    [-11, -10],
    [-65, 42],
  ])
  area('walk', -0.018, [
    [-29, 36.8],
    [34, -3],
    [38, 3],
    [-25, 42],
  ])
  area('paving', -0.03, [
    [-73, 46],
    [-30, 34],
    [-25, 38],
    [-73, 55],
  ])
  garden(site, early)
  if (early) return
  area('walk', -0.026, [
    [-23, 38],
    [1, 21],
    [14, 39],
    [-11, 56],
  ])
  area('paving', -0.034, [
    [2, -23],
    [32, -43],
    [55, -6],
    [27, 4],
  ])
  area('gravel', -0.055, [
    [-63, 30],
    [-48, 22],
    [-33, 39],
    [-55, 47],
  ])
  // Stone coping and trim on the terrace.
  const borders: Plan[] = [
    [-23, 38],
    [-11, 56],
    [14, 39],
    [3, 23],
  ]
  for (let i = 1; i < borders.length; i++) {
    const wall = new Wall(site, local(borders[i - 1]), local(borders[i]))
    wall.box('plinth', 0, -0.08, wall.length, 0.29, -0.25, 0.25)
    wall.box('mortar', 0, 0.21, wall.length, 0.085, -0.275, 0.275)
    wall.box('hedge', 0, 0.29, wall.length, 0.67, -0.23, 0.23)
  }
  for (const q of [
    [-33.8, 37],
    [-5, 1.1],
    [12, -6.3],
    [-41, 22],
  ] as Plan[])
    site.element('furniture', at(local(q), 0), () => lamp(site, local(q)))
  // Wooden benches on the square.
  for (const x of [-16, -11, 2]) {
    const seat = new Wall(site, local([x, -4]), local([x + 2.42, -5.7]))
    site.element('furniture', seat.p(1.4, 0), () => {
      for (const a of [0.2, 2.4]) seat.box('iron', a, 0, 0.11, 0.44, 0, 0.62)
      for (let j = 0; j < 4; j++) seat.box('door', 0, 0.44, 2.81, 0.071, j * 0.156, j * 0.156 + 0.14)
      for (let j = 0; j < 3; j++) seat.box('door', 0, 0.61 + j * 0.144, 2.81, 0.124, -0.086, 0)
      for (const a of [0.2, 2.4]) seat.box('iron', a, 0, 0.083, 1.01, 0, 0.05)
    })
  }
}
