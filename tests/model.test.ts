import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frame, home, move, project } from '../src/render/camera.ts'
import { random } from '../src/math.ts'
import { schloss, toModel, visibleAt } from '../src/world/plate.ts'
import { crease } from '../tools/creases.ts'

test('Zeitintervalle sind links geschlossen und rechts offen', () => {
  assert.equal(visibleAt({ from: 1975 }, 1975), true)
  assert.equal(visibleAt({ until: 1975 }, 1975), false)
  assert.equal(visibleAt({ from: 2020, until: 2023 }, 2019), false)
})
test('Die Position im Modell lässt die Quellkoordinaten unverändert', () => {
  assert.throws(() => toModel({ ...schloss, anchor: undefined }, 10, 10, 0.1))
  const plate = { ...schloss, anchor: [100, 200] as [number, number] }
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
