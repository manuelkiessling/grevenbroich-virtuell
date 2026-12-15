import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Part } from '../src/architecture/parts.ts'
import type { Point } from '../src/math.ts'
import type { Layer } from '../src/real/render.ts'
import { measure, subset } from '../src/real/fold.ts'
import { morph } from '../src/real/morph.ts'
import { transition } from '../src/real/transition.ts'

const image = {} as HTMLImageElement
function facet(part: Part, ...points: Point[]): Layer {
  return {
    image,
    ranges: [{ start: 0, end: points.length, part }],
    vertices: Float32Array.from(points.flatMap(([x, y, z]) => [x, y, z, x / 8, y / 8])),
    detail: {
      image,
      material: 'brick',
      period: 4,
      coords: Float32Array.from(points.flatMap(([x, y]) => [x * 2, y * 2])),
    },
  }
}
function workshop(owner = 'werkstatt') {
  return [
    facet({ kind: 'wall', owner }, [0, 0, 0], [4, 0, 0], [2, 8, 0]),
    facet({ kind: 'roof', owner, anchor: [0, 4, 0] }, [0, 4, 0], [0, 4, 3], [2, 8, 0]),
    facet({ kind: 'chimney', owner, anchor: [2, 8, 1] }, [2, 8, 1], [3, 8, 1], [3, 13, 1]),
  ]
}
const heights = ({ vertices: v }: Layer) => v.filter((_, i) => i % 5 === 1)
test('Dach und Giebel teilen die Faltkante und interpolieren beide UV-Paare', () => {
  const shell = workshop()
  const volumes = measure(shell)
  const b = volumes.get('werkstatt')!
  assert.deepEqual([b.base, b.eave, b.top], [0, 4, 8])
  b.changed = true
  for (const layer of shell.slice(0, 2)) {
    const cut = subset(layer, layer.ranges!, volumes)
    assert.ok(heights(cut).includes(6))
    const { vertices: v, detail } = cut
    assert.equal(v.length % 15, 0)
    assert.equal(detail!.coords.length, (v.length * 2) / 5)
    for (let i = 0; i < v.length / 5; i++) {
      assert.equal(v[i * 5 + 3], v[i * 5] / 8)
      assert.equal(v[i * 5 + 4], v[i * 5 + 1] / 8)
      assert.equal(detail!.coords[i * 2], v[i * 5] * 2)
      assert.equal(detail!.coords[i * 2 + 1], v[i * 5 + 1] * 2)
    }
  }
  const plan = morph([], shell)
  const [wall, roof, stack] = plan.layers
  plan.sample(0)
  assert.ok(Math.max(...heights(wall), ...heights(roof)) < 0)
  plan.sample(0.6)
  assert.equal(Math.min(...heights(wall)), 0)
  assert.ok(Math.max(...heights(roof)) < 5)
  plan.sample(0.735)
  assert.ok(roof.shading!.some((n) => n !== 1))
  assert.equal(Math.max(...heights(wall)), Math.max(...heights(roof)))
  assert.equal(new Set(heights(stack)).size, 1)
  plan.sample(1)
  assert.ok(roof.shading!.every((n) => n === 1))
  assert.deepEqual(stack.vertices, shell[2].vertices)
})

test('Neue Fenster, Flügel und Portale bewegen sich unabhängig am unveränderten Baukörper', () => {
  const owner = 'laden',
    wall = workshop(owner)[0]
  const trim = (kind: Part['kind'], y: number, facing = 0) =>
    facet({ kind, owner, anchor: [1, y, 0], facing }, [1, y, 0], [2, y, 0], [1, y + 1, 0])
  const fixed = trim('window', 5)
  const plan = morph([wall, fixed], [fixed, wall, trim('window', 2), trim('shutter', 2, 1), trim('door', 0)])
  const moving = plan.layers.filter((l) => l.dynamic)
  assert.equal(moving.length, 3)
  const [frame, shutter, door] = moving.map((l) => l.vertices)
  plan.sample(0.65)
  assert.ok(frame[5] > 1)
  assert.ok(shutter[7] < -0.4)
  assert.equal(shutter[0], 1)
  assert.ok(door[10] > 1)
  assert.equal(door[1], 0)
  plan.sample(1)
  assert.deepEqual([...frame], [...shutter])
  assert.equal(door[10], 1)
})
test('Richtungswechsel ist sprungfrei und driftet auch bei Wiederholung nicht', async () => {
  const a = workshop(),
    b = workshop('halle')
  const original = b.map((l) => l.vertices.slice())
  const plan = await transition(
    { key: 'a', index: 2, layers: a },
    { key: 'b', index: 8, layers: [...a, ...b] },
  )
  const moving = (ms: number) =>
    plan
      .frame(ms)
      .layers.filter((l) => l.dynamic)
      .map((l) => l.vertices.slice())
  assert.equal(plan.frame(0).index, 2)
  const first = moving(600)
  const second = moving(1200)
  assert.notDeepEqual(first, second)
  assert.equal(plan.aim('c'), false)
  assert.ok(plan.aim('a'))
  assert.deepEqual(moving(1500), second)
  assert.deepEqual(moving(2100), first)
  assert.equal(plan.frame(3000).done, true)
  plan.aim('b')
  moving(4000)
  assert.deepEqual(moving(4600), first)
  assert.equal(plan.frame(9000).index, 8)
  assert.deepEqual(
    b.map((l) => l.vertices),
    original,
  )
})
test('Beim Ersatz am selben Ort ist die alte Halle vor dem Neubau abgesenkt', () => {
  const plan = morph(workshop(), workshop('fabrik'))
  plan.sample(0.5)
  for (const l of plan.layers) assert.ok(Math.max(...heights(l)) < 0)
})
test('Flachdach, einzelnes neues Dach und fehlendes Dach haben endliche Zwischenstände', () => {
  const owner = 'stand'
  const wall = facet({ kind: 'wall', owner }, [0, 0, 0], [2, 0, 0], [0, 4, 0])
  const flat = facet({ kind: 'roof', owner, anchor: [0, 4, 0] }, [0, 4, 0], [0, 4, 2], [2, 4, 0])
  for (const plan of [morph([], [wall]), morph([], [wall, flat]), morph([wall], [wall, flat])]) {
    for (const t of [0, 0.28, 0.7, 1]) {
      plan.sample(t)
      for (const l of plan.layers) assert.ok(l.vertices.every(Number.isFinite))
    }
  }
  const plan = morph([wall], [wall, flat])
  const lid = plan.layers.find((l) => l.dynamic)!
  plan.sample(0)
  assert.equal(lid.vertices[7], 0)
  plan.sample(0.71)
  assert.ok(lid.vertices[6] > 4)
  plan.sample(1)
  assert.deepEqual(lid.vertices, flat.vertices)
})
test('Bildwechsel, unsegmentierter Scan und fehlende Ersatzgeometrie', async () => {
  const a = workshop(),
    b = [...a, ...workshop('halle')]
  const past = { key: 'früher', index: 0, epoch: 'a', layers: a }
  const recent = { key: 'später', index: 1, epoch: 'b', layers: b }
  const scan = {
    key: 'scan',
    index: 2,
    epoch: 'b',
    layers: [{ ...a[0], ranges: undefined }],
    proxy: async () => b,
  }
  const same = await transition(recent, scan)
  const mixed = await transition(past, scan)
  assert.equal(mixed.duration, same.duration + (await transition(past, recent)).duration)
  assert.ok(mixed.frame(0).layers.some((l) => l.dynamic))
  assert.equal(mixed.frame(mixed.duration).layers.at(-1)!.vertices, scan.layers[0].vertices)
  const fallback = await transition(past, {
    ...scan,
    proxy: async () => {
      throw Error('offline')
    },
  })
  assert.equal(fallback.duration, same.duration)
  assert.ok(fallback.frame(0).layers.every((l) => !l.dynamic))
})
