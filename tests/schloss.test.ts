import { test } from 'node:test'
import assert from 'node:assert/strict'
import { point, buildSchloss } from '../src/model/schloss.ts'
import { cross, dot, minus, unit } from '../src/math.ts'
import { views, project, schlossPlan } from '../src/render/camera.ts'
import { schloss, schlossMap } from '../src/world/plate.ts'
import { geometry, pack } from '../tools/atlas.ts'
import { STRIDE } from '../src/render/format.ts'

test('Schlossplatz behält Metermaß, Nordrichtung und den amtlichen Anker', () => {
  assert.deepEqual(schloss.anchor, [331117, 5662166])
  assert.deepEqual(point([-11, 16]), [0, 0, 0])
  assert.deepEqual(point([-3, 8], 8), [1, 1, -1])
  for (const name of [schloss.title, 'Südwestgiebel', 'Schlosshof']) {
    assert.equal(views[name]().place, schloss)
    assert.equal(views[name]().single, true)
  }
  assert.equal(views.Papierstadt().place, undefined)
})

test('Grundriss und First treffen die LoD2-Stützpunkte im Maßstab der Platte', () => {
  const vertices = buildSchloss().flatMap((f) => f.points)
  // Selected points measured in the original file, with 15 cm rounding tolerance.
  for (const [e, n, h] of [
    [331096.515, 5662152.841, 0],
    [331126.697, 5662173.67, 0],
    [331128.788, 5662162.06, 0],
    [331127.735, 5662167.86, 20.614],
  ]) {
    const matches = vertices.some(
      ([x, y, z]) => Math.hypot(x * 8 + 331117 - e, y * 8 - h, 5662166 - z * 8 - n) < 0.15,
    )
    assert.ok(matches, [e, n, h].join(', '))
  }
})

test('Das Schloss besteht aus ebenen Zuschnitten mit eigenem Geometriebudget', () => {
  const faces = buildSchloss()
  for (const { points, color } of faces) {
    assert.match(color, /^[0-9a-f]{6}$/)
    const [a, b, c] = points
    const n = unit(cross(minus(b, a), minus(c, a)))
    for (const v of points) {
      assert.ok(Math.abs(dot(minus(v, a), n)) < 1e-6, JSON.stringify(points))
      assert.ok(Math.hypot(...v) < 8)
    }
    for (let i = 2; i < points.length; i++) {
      const triangle = cross(minus(points[i - 1], a), minus(points[i], a))
      assert.ok(dot(triangle, n) > 1e-8, JSON.stringify(points))
    }
  }
  const atlas = pack(faces, 50, 2048)
  const data = geometry(atlas)
  assert.ok(data.every(Number.isFinite))
  assert.ok(atlas.height <= 2048)
  assert.ok(data.length / (3 * STRIDE) + 2 <= 1200)
})

test('Papier und Luftbild teilen exakt dasselbe UTM-Raster', () => {
  const plan = schlossPlan()
  const {
    width,
    height,
    bounds: [west, south, east, north],
  } = schlossMap
  for (const [e, n, x, y] of [
    [west, north, 0, 0],
    [east, south, width, height],
    [331119, 5662164, width / 2, height / 2],
  ]) {
    const [u, v] = project(plan, point([e - 331128, 5662182 - n], 20))
    assert.ok(Math.abs(u + width / 2 - x) < 1e-6)
    assert.ok(Math.abs(v + height / 2 - y) < 1e-6)
  }
})
