import { macPlatform } from '../src/navigation.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { city, schloss } from '../src/world/plate.ts'
import { STRIDE, ranges } from '../src/render/format.ts'
import { decodeCity, decodeTerrain } from '../src/render/city.ts'
import { frame, home, location, project, views, travel } from '../src/render/camera.ts'
import { approach } from '../src/crossing.ts'
import { panBetween } from '../src/controls.ts'
import { camera as perspective, type Orbit, travelOrbit, defaultDistance } from '../src/real/render.ts'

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
  const src = Uint8Array.from(gunzipSync(readFileSync('public/innenstadt/karton.bin')))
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

test('Gelände bedeckt die ganze Platte. An der Erft liegt das Ufer rund drei Meter höher.', () => {
  const bytes = Uint8Array.from(gunzipSync(readFileSync('public/innenstadt/gelaende.bin')))
  const mesh = decodeTerrain(bytes.buffer)
  const v = mesh.vertices
  assert.ok(v.every(Number.isFinite))
  const metres = 1 / schloss.unitsPerMetre
  let area = 0,
    steps = 0
  const probes = [
    { x: -22, z: -84, y: NaN },
    { x: -2, z: -84, y: NaN },
  ]
  for (let i = 0; i < v.length; i += STRIDE * 3) {
    const j = i + STRIDE,
      k = j + STRIDE
    const x = v[i] * metres,
      z = v[i + 2] * metres
    const a = v[j] * metres - x,
      b = v[j + 2] * metres - z,
      c = v[k] * metres - x,
      d = v[k + 2] * metres - z
    const det = a * d - b * c
    if (!det) {
      steps++
      continue
    }
    area += Math.abs(det) / 2
    for (const p of probes) {
      const u = ((p.x - x) * d - (p.z - z) * c) / det
      const t = ((p.z - z) * a - (p.x - x) * b) / det
      if (u >= 0 && t >= 0 && u + t <= 1)
        p.y = 51.5 + metres * (v[i + 1] * (1 - u - t) + v[j + 1] * u + v[k + 1] * t)
    }
  }
  assert.equal(area, 1240 * 1120)
  assert.ok(steps > 1000, 'Schnittkanten fehlen')
  assert.ok(
    Math.abs(probes[0].y - 48.93) < 0.45 && Math.abs(probes[1].y - 52.01) < 0.45,
    JSON.stringify(probes),
  )
  assert.ok(v.length / STRIDE / 3 < 80000)
  const view = frame(views.Erftufer(), 900, 600)
  const visible = ranges({ ...mesh, light: {} as HTMLImageElement }, view, 900, 600)
  assert.ok(visible.reduce((n, b) => n + b.count, 0) * STRIDE < v.length / 3)
  assert.throws(() => decodeTerrain(bytes.slice(0, -2).buffer))
  bytes[8] ^= 1
  assert.throws(() => decodeTerrain(bytes.buffer))
})

test('Vorwärts und rückwärts bleiben auch in der Draufsicht auf der optischen Achse', () => {
  for (const tilt of [0.14, 0.7, Math.PI / 2])
    for (const yaw of [-2.4, 0, 1.3]) {
      const paper = { ...home(), yaw, elevation: tilt }
      const origin = [...paper.origin]
      const before = frame(paper, 1000, 700)
      travel(paper, 0, 22, 1000, 700)
      const after = frame(paper, 1000, 700)
      assert.ok(after.pixels > before.pixels)
      assert.deepEqual(after.origin, origin)
      assert.deepEqual(after.eye, before.eye)
      travel(paper, 0, -22, 1000, 700)
      assert.ok(Math.abs(paper.zoom - home().zoom) < 1e-12)
      const orbit: Orbit = { yaw, tilt, zoom: 1, center: [0, 0, 0] }
      const start = perspective(orbit, 1000, 700)
      travelOrbit(orbit, 0, 22, 1000, 700)
      const next = perspective(orbit, 1000, 700)
      // Rows x/y encode the lens. Only the depth of the focus changes.
      assert.deepEqual(next.x, start.x)
      assert.deepEqual(next.y, start.y)
      assert.deepEqual(next.z.slice(0, 3), start.z.slice(0, 3))
      assert.ok(next.z[3] < start.z[3])
      if (tilt === Math.PI / 2) assert.equal(next.z[1], -1)
      travelOrbit(orbit, 0, -22, 1000, 700)
      assert.ok(Math.abs(orbit.distance! - defaultDistance) < 1e-10)
      travelOrbit(orbit, 20, 0, 1000, 700)
      assert.equal(orbit.center[1], 0)
      assert.ok(Math.abs(orbit.center[0] * Math.sin(yaw) + orbit.center[2] * Math.cos(yaw)) < 1e-10)
    }
})

test('Die Plattform bestimmt die Zusatztaste für das Drehen', () => {
  assert.equal(macPlatform('MacIntel'), true)
  assert.equal(macPlatform('Win32'), false)
  assert.equal(macPlatform('Linux x86_64'), false)
})
