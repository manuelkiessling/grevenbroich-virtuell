import { test } from 'node:test'
import assert from 'node:assert/strict'
import { world, reference, visible, layouts } from '../src/world/grid.ts'
import { frame, project, views } from '../src/render/camera.ts'
import { STRIDE } from '../src/render/format.ts'
import { variations } from '../src/render/palette.ts'
import { geometry, pack } from '../tools/atlas.ts'
import { buildModel } from '../src/model/scene.ts'

test('32 × 32 abzüglich sechs Platten an jeder Ecke ergibt 1.000 eindeutige Standorte', () => {
  assert.equal(world.length, 1000)
  assert.equal(new Set(world.map((p) => p.x + '/' + p.z)).size, 1000)
  assert.equal(new Set(world.map((p) => p.turn + '/' + p.palette)).size, 2 * layouts)
  assert.ok(world.includes(reference))
  const vertices = geometry(pack(buildModel(0), 14, 512))
  const options = variations(vertices)
  assert.equal(options.length, layouts)
  assert.equal(options[0], vertices)
  assert.equal(variations(vertices), options)
  for (const copy of options) {
    for (let i = 0; i < vertices.length; i++)
      if (i % STRIDE < 5 || i % STRIDE >= 8) assert.equal(vertices[i], copy[i])
  }
})

test('Gesamtansicht umfasst auch auf kleinen Bildschirmen die ganze Welt', () => {
  for (const [w, h] of [
    [320, 568],
    [844, 390],
    [1920, 1080],
  ]) {
    const f = frame(views['Alle 1.000 Platten'](), w, h)
    assert.equal(visible(f, w, h, false).length, 1000)
    for (const t of world) {
      for (const dx of [-5, 5])
        for (const dz of [-3.6, 3.6]) {
          const [x, y] = project(f, [t.x + dx, 0, t.z + dz])
          assert.ok(Math.abs(x) <= w / 2 && Math.abs(y) <= h / 2)
        }
    }
  }
})

test('Bildausschnitt blendet entfernte Platten aus und behält angeschnittene Platten', () => {
  for (const yaw of [-2, -0.4, 0.51, 1.56, 2.4]) {
    const f = frame({ ...views['Papierstadt'](), yaw }, 1024, 720)
    const tiles = visible(f, 1024, 720, false)
    assert.ok(tiles.length > 10 && tiles.length < 80)
    for (const p of world) {
      for (const corner of [
        [5, 0, 3.6],
        [-5, 0, -3.6],
        [-2.54, 3.173, -1.185],
      ]) {
        const [x, y] = project(f, [p.x + corner[0] * p.turn, corner[1], p.z + corner[2] * p.turn])
        if (Math.abs(x) < 512 && Math.abs(y) < 360) assert.ok(tiles.includes(p))
      }
    }
    assert.deepEqual(visible(f, 1024, 720, true), [reference])
  }
})
