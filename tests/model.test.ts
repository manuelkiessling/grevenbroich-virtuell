import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildModel } from '../src/model/scene.ts'
import { detailFor, frame, home, move, project } from '../src/render/camera.ts'
import { cross, dot, minus, random, unit } from '../src/math.ts'
import { study, toModel, visibleAt } from '../src/world/plate.ts'
import { geometry, pack } from '../tools/atlas.ts'
import { crease } from '../tools/creases.ts'
import { STRIDE } from '../src/render/format.ts'

test('Zeitintervalle sind links geschlossen und rechts offen', () => {
  assert.equal(visibleAt({ from: 1975 }, 1975), true)
  assert.equal(visibleAt({ until: 1975 }, 1975), false)
  assert.equal(visibleAt({ from: 2020, until: 2023 }, 2019), false)
})
test('Geografische Quellen bleiben von der Anordnung der Platten getrennt', () => {
  assert.throws(() => toModel(study, 10, 10, 0.1))
  assert.equal(study.origin.kind, 'study')
  const plate = { ...study, anchor: [100, 200] as [number, number] }
  const moved = { ...plate, offset: [10, 0, -1] as [number, number, number] }
  assert.deepEqual(toModel(moved, 110, 220, 0.1), [11, 0, -3])
  assert.deepEqual(toModel(plate, 110, 220, 0.1), [1, 0, -2])
  assert.deepEqual(plate.anchor, [100, 200])
})
test('Ein Bildpunkt bleibt beim Schieben über mehrere Blickwinkel unter dem Zeiger', () => {
  for (const yaw of [-3, 0.5, 2])
    for (const elevation of [0.15, 0.52, 1.52]) {
      const camera = { ...home(), yaw, elevation }
      const p = camera.origin
      move(camera, 16, -7, 1280, 720)
      const [x, y] = project(frame(camera, 1280, 720), p)
      assert.ok(Math.abs(x - 16) < 1e-6 && Math.abs(y + 7) < 1e-6)
    }
})
test('Stabile Stufen beim Wechsel der Auflösung', () => {
  assert.equal(detailFor(20), 0)
  assert.equal(detailFor(26, 0), 0)
  assert.equal(detailFor(26, 1), 1)
  assert.equal(detailFor(46, 1), 1)
  assert.equal(detailFor(46, 2), 2)
  assert.equal(detailFor(51), 2)
})
for (const d of [0, 1, 2] as const)
  test('Stufe ' + d + ' hat ebene Schnitte, endliche Werte und ein Dreiecksbudget', () => {
    const faces = buildModel(d)
    for (const { points, color } of faces) {
      assert.match(color, /^[0-9a-f]{6}$/)
      const [a, b, c] = points
      const n = unit(cross(minus(b, a), minus(c, a)))
      for (const q of points) assert.ok(Math.abs(dot(minus(q, a), n)) < 1e-6, JSON.stringify(points))
      for (let i = 2; i < points.length; i++) {
        const triangle = cross(minus(points[i - 1], a), minus(points[i], a))
        assert.ok(dot(triangle, n) > 1e-8, JSON.stringify(points))
      }
    }
    const atlas = pack(faces, [14, 28, 50][d], [512, 1024, 2048][d])
    assert.ok(atlas.height <= 2048)
    const data = geometry(atlas)
    assert.ok(data.every(Number.isFinite))
    assert.ok(data.length / (3 * STRIDE) + 2 <= [210, 345, 430][d])
    for (let i = 0; i < data.length; i += STRIDE) {
      assert.ok(data[i + 3] > 0 && data[i + 3] < 1 && data[i + 4] > 0 && data[i + 4] < 1)
    }
    assert.deepEqual(data, geometry(pack(buildModel(d), [14, 28, 50][d], [512, 1024, 2048][d])))
  })
test('Falten modulieren das Licht begrenzt und reproduzierbar', () => {
  const rng = random(12)
  let sum = 0
  for (let i = 0; i < 2000; i++) {
    const x = rng() * 10 - 5,
      z = rng() * 7 - 3.5
    const a = crease([0, 1, 0], x, 0, z)
    assert.equal(a, crease([0, 1, 0], x, 0, z))
    assert.ok(Math.abs(a) < 0.21)
    sum += Math.abs(a)
  }
  assert.ok(sum / 2000 > 0.002 && sum / 2000 < 0.04)
})
