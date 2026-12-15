import { test } from 'node:test'
import assert from 'node:assert/strict'
import { focus } from '../src/real/focus.ts'
import { architecture } from '../src/architecture/castle.ts'
import { Site, Wall } from '../src/architecture/structure.ts'
import { charts, encode } from '../tools/design/mesh.ts'
import { decode } from '../src/real/architecture.ts'
import { unit, cross, minus, dot } from '../src/math.ts'
import { kinds } from '../src/architecture/parts.ts'
import { stride } from '../src/architecture/format.ts'
import { swatch } from '../tools/design/materials.ts'

test('Fassaden lassen Fenster offen und prüfen die Laibungen', () => {
  const site = new Site(),
    wall = new Wall(site, [0, 0], [6, 0])
  wall.holes.push({ x: 1, y: 2, w: 2, h: 2, depth: 0.34 })
  wall.build('historic', 5)
  const front = site.faces.filter((f) => f.points.every((p) => p[2] === 0))
  const area = front.reduce((sum, { points: [a, , c] }) => sum + (c[0] - a[0]) * (c[1] - a[1]), 0)
  assert.equal(area, 26)
  assert.equal(site.faces.filter((f) => f.points.some((p) => p[2] === 0.34)).length, 4)
  wall.holes.push({ x: 2, y: 1, w: 2, h: 2, depth: 0.2 })
  assert.throws(() => wall.build('historic', 5), /Overlapping/)
  wall.holes[1].x = 5
  assert.throws(() => wall.build('historic', 5), /outside/)
})
for (const early of [false, true])
  test(
    'Detailmodell ' + (early ? 'Palas' : 'Ensemble') + ' hat konsistente Geometrie und Texturkoordinaten',
    () => {
      const site = architecture(early)
      const has = (name: string) => site.faces.some((f) => f.finish === name)
      assert.equal(has('shutter'), !early)
      assert.equal(has('lime'), !early)
      assert.equal(has('wing'), !early)
      assert.ok(has('glass') && has('historic') && has('slate'))
      for (const { points } of site.faces) {
        const [a, b, c] = points
        const n = unit(cross(minus(b, a), minus(c, a)))
        for (const q of points) assert.ok(Math.abs(dot(minus(q, a), n)) < 1e-6)
        for (let i = 2; i < points.length; i++) {
          const triangle = cross(minus(points[i - 1], a), minus(points[i], a))
          assert.ok(dot(triangle, n) > 1e-8)
        }
      }
      const atlas = charts(site)
      assert.ok(atlas.width <= 2048 && atlas.height <= 2048)
      const bytes = encode(atlas)
      const groups = decode(bytes.buffer as ArrayBuffer)
      const triangles = groups.reduce((sum, g) => sum + g.vertices.length / 15, 0)
      assert.equal(
        triangles,
        site.faces.reduce((sum, f) => sum + f.points.length - 2, 0),
      )
      assert.ok(triangles < (early ? 20000 : 35000))
      const length = bytes.readUInt32LE(0)
      assert.equal(bytes.length, 4 + length + (length % 2) + triangles * 3 * stride * 2)
      const parts = new Set(groups.flatMap((g) => g.ranges.map((r) => r.part).filter((p) => p !== undefined)))
      if (!early) assert.deepEqual(new Set([...parts].map((p) => p.kind)), new Set(kinds))
      for (const part of parts) {
        if (part.kind !== 'wall') assert.ok(part.anchor?.every(Number.isFinite))
        if (part.kind === 'shutter') assert.ok(Math.abs(part.facing!) === 1)
        if (part.kind === 'window')
          assert.ok(groups.filter((g) => g.ranges.some((r) => r.part === part)).length >= 2)
      }
      for (const { vertices, coords, ranges } of groups) {
        let start = 0
        for (const span of ranges) {
          assert.equal(start, span.start)
          assert.ok(span.end > start && span.end % 3 === 0)
          start = span.end
        }
        assert.equal(start * 5, vertices.length)
        assert.equal(vertices.length * 2, coords.length * 5)
        assert.ok(coords.every(Number.isFinite))
        assert.ok(vertices.every((v, i) => Number.isFinite(v) && (i % 5 < 3 || (v > 0 && v < 1))))
      }
      assert.throws(() => decode(bytes.buffer.slice(0, -2) as ArrayBuffer), /Ungültig/)
    },
  )
test('Materialien werden ohne Foto aus demselben Startwert reproduziert', () => {
  const brick = swatch('brick', 128)
  assert.deepEqual(brick, swatch('brick', 128))
  assert.notDeepEqual(brick, swatch('slate', 128))
})

test('Doppelklick trifft auch bei umgekehrter Zeichenreihenfolge die vordere Fassade', () => {
  const plane = (z: number) => ({
    vertices: new Float32Array([-8, -8, z, 0, 0, 8, -8, z, 0, 0, 0, 8, z, 0, 0]),
  })
  const pose = { yaw: 0, tilt: 0, zoom: 1, center: [0, 0, 0] as [number, number, number] }
  const target = focus([plane(0), plane(3)], pose, 750, 540, 385, 270)!
  assert.ok(Math.abs(target.center[0] - 85 / 88) < 1e-6)
  assert.equal(target.center[2], 3)
  assert.ok(target.zoom > pose.zoom)
  assert.deepEqual(focus([plane(3), plane(0)], pose, 750, 540, 385, 270), target)
  assert.equal(focus([plane(3)], pose, 750, 540, 0, 0), undefined)
})
