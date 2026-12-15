import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { city } from '../src/world/plate.ts'
import { STRIDE, ranges } from '../src/render/format.ts'
import { decodeCity } from '../src/render/city.ts'
import { frame, home, location, project, views } from '../src/render/camera.ts'
import { approach } from '../src/crossing.ts'
import { panBetween } from '../src/controls.ts'
import { camera as perspective } from '../src/real/render.ts'

test('Die Übersicht enthält alle vier Ecken der Innenstadtplatte', () => {
  const [w, s, e, n] = city.bounds
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1920, 1080],
  ]) {
    const f = frame(home(), width, height)
    for (const a of [w, e])
      for (const b of [s, n]) {
        const [x, y] = project(f, location(a, b, 0))
        assert.ok(Math.abs(x) < width / 2 && Math.abs(y) < height / 2)
      }
  }
})
test('Geometrie der Innenstadt hat gültige Blöcke und spart entfernte Viertel aus', () => {
  const src = Uint8Array.from(gunzipSync(readFileSync('public/innenstadt/stadt.bin')))
  const mesh = decodeCity(src.buffer)
  assert.ok(mesh.buildings > 2000 && mesh.trees > 1000)
  assert.ok(mesh.vertices.every(Number.isFinite))
  let end = 0
  for (const b of mesh.blocks) {
    assert.equal(b.start, end)
    assert.ok(b.count > 0 && b.count % 3 === 0)
    end += b.count
  }
  assert.equal(end * STRIDE, mesh.vertices.length)
  assert.ok(end / 3 < 100000)
  const batch = { ...mesh, light: {} as HTMLImageElement }
  const scene = frame(views['Altes Schloss'](), 900, 600)
  assert.ok(ranges(batch, scene, 900, 600).reduce((n, b) => n + b.count, 0) < end / 5)
  assert.throws(() => decodeCity(src.slice(0, -4).buffer))
})
test('Die Überfahrt hält Blickrichtung, Neigung und Metermaß am Ziel', () => {
  for (const yaw of [-2.5, -0.4, 1.3])
    for (const [w, h] of [
      [390, 844],
      [1280, 720],
    ]) {
      const from = { ...home(), yaw }
      const { target, orbit } = approach(from, w, h)
      assert.equal(orbit.yaw, yaw)
      assert.equal(orbit.tilt, from.elevation)
      const f = frame(target, w, h),
        real = perspective(orbit, w, h)
      assert.ok(Math.abs(Math.hypot(...real.x.slice(0, 3)) / 88 - f.pixels / 8) < 1e-6)
      for (const t of [0, 0.16, 0.51, 0.76, 1]) {
        const a = panBetween(from, target, t),
          b = panBetween(target, from, 1 - t)
        assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-7))
      }
    }
})
