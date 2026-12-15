import { clamp } from '../math.ts'
import { morph } from './morph.ts'
import type { Layer, Orbit, raster } from './render.ts'

export type Scene = {
  key: string
  layers: Layer[]
  index: number
  epoch?: string
  proxy?: () => Promise<Layer[]>
}
export type Transition = Awaited<ReturnType<typeof transition>>

// One camera, clock and set of moving vertices for both renderers. Only the
// portion that blends two different lighting records needs a second pass.
export async function transition(from: Scene, to: Scene) {
  const crosses = from.epoch !== to.epoch
  const proxy = async (s: Scene) => (crosses && s.proxy ? s.proxy().catch(() => s.layers) : s.layers)
  const [a, b] = await Promise.all([proxy(from), proxy(to)])
  const stages: ReturnType<typeof morph>[] = []
  if (from.layers !== a) stages.push(morph(from.layers, a, true))
  const labelled = (layers: Layer[]) => layers.some((l) => l.ranges?.some((r) => r.part))
  stages.push(morph(a, b, !labelled(a) || !labelled(b)))
  if (to.layers !== b) stages.push(morph(b, to.layers, true))
  const duration = stages.reduce((s, f) => s + f.duration, 0)
  let elapsed = 0,
    previous: number | undefined,
    direction = 1
  return {
    from,
    to,
    duration,
    aim(key: string) {
      if (key !== from.key && key !== to.key) return false
      direction = key === to.key ? 1 : -1
      previous = undefined
      return true
    },
    frame(now: number) {
      const dt = previous === undefined ? 0 : Math.max(0, now - previous)
      previous = now
      elapsed = clamp(elapsed + dt * direction, 0, duration)
      let at = elapsed
      let stage = stages[0]
      for (const s of stages) {
        stage = s
        if (at <= s.duration) break
        at -= s.duration
      }
      return {
        layers: stage.layers,
        mix: stage.sample(at / stage.duration),
        progress: elapsed / duration,
        index: from.index + ((to.index - from.index) * elapsed) / duration,
        done: direction > 0 ? elapsed === duration : elapsed === 0,
      }
    },
  }
}

export function paint(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  draw: ReturnType<typeof raster>,
  orbit: Orbit,
  width: number,
  height: number,
  frame: ReturnType<Transition['frame']>,
) {
  const { layers, mix } = frame
  overlay.hidden = !(mix > 0 && mix < 1)
  if (mix < 1) draw(layers, orbit, width, height, true, -1)
  if (mix > 0 && mix < 1) {
    if (overlay.width !== width || overlay.height !== height) {
      overlay.width = width
      overlay.height = height
    }
    const ctx = overlay.getContext('2d')!
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(canvas, 0, 0)
    overlay.style.opacity = String(1 - mix)
  }
  if (mix > 0) draw(layers, orbit, width, height, true, 1)
}
