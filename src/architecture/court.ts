import { type Point, plus } from '../math.ts'
import { entrance, lights } from './joinery.ts'
import { Wall } from './structure.ts'

// Looking into the courtyard, increasing wall coordinates run right to left.
// Keep the elevated entrance at the west end and the café near the tower.
export function courtyard(w: Wall) {
  const site = w.site
  const rail = (a: Point, b: Point, r = 0.023) => site.pipe('rail', a, b, r, 5)
  entrance(w, 9.2, 2.1, 1.4, 2.54)
  w.box('plinth', 8.05, 0, 2.24, 2.1, 0, 1.86)
  w.box('stone', 7.93, 2.01, 2.46, 0.11, 0, 1.92)
  for (let i = 0; i < 11; i++)
    w.box('plinth', 8.04, 0, 1.87, (11 - i) * 0.175, 1.86 + i * 0.29, 2.15 + i * 0.29)
  for (const x of [8.12, 9.83]) {
    const p = (n: number, dy: number) => w.p(x, 2.1 - 0.175 * n + dy, 1.86 + n * 0.29)
    for (let i = 0; i < 12; i++) rail(p(i, 0), p(i, 0.94))
    rail(p(0, 0.94), p(11, 0.94), 0.045)
    rail(p(0, 0.94), w.p(x, 3.04, 0.02), 0.044)
    for (let j = 1; j <= 6; j++) rail(w.p(x, 2.1, j * 0.29), w.p(x, 3.04, j * 0.29))
  }
  lights(w, 13.53, 0.39, 1.34, 1.91, 'barred')
  entrance(w, 24.8, 0.02, 3.1, 2.86)
  w.box('oak', 22.68, 2.95, 4.27, 0.39, 0, 0.5)
  for (const cx of [20.4, 26]) {
    const origin = w.p(cx, 0, 3.32)
    site.element('furniture', origin, () => {
      const p = (i: number, r: number, y: number): Point =>
        plus(origin, [Math.cos((i * Math.PI) / 4) * r, y, Math.sin((i * Math.PI) / 4) * r])
      site.pipe('plinth', origin, p(0, 0, 0.112), 0.51, 8)
      site.pipe('lead', origin, p(0, 0, 3.53), 0.046, 8)
      for (let i = 0; i < 8; i++) {
        const a = p(i, 2.51, 2.63),
          b = p(i + 1, 2.51, 2.63)
        site.patch('awning', [a, b, p(0, 0, 3.47)])
        site.patch('awning', [a, b, p(i + 1, 2.51, 2.51), p(i, 2.51, 2.51)])
        rail(a, p(0, 0, 3.45), 0.017)
      }
      for (const sign of [-1, 1]) {
        const x = cx + sign * 1.35
        const axis = (y: number) => w.p(x, y, 3.38)
        site.pipe('iron', axis(0), axis(0.76), 0.062, 6)
        site.pipe('oak', axis(0.72), axis(0.81), 0.55, 10)
        site.pipe('red', w.p(x, 0, 5.67), w.p(x, 0.52, 5.67), 0.32, 9)
        site.pipe('hedge', w.p(x, 0.51, 5.67), w.p(x, 1.25, 5.67), 0.28, 7)
      }
    })
  }
}
