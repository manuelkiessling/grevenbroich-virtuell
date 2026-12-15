import { clamp } from '../math.ts'
import { morph } from './morph.ts'
import type { Layer, Orbit, raster } from './render.ts'

export type Scene = {
  key: string
  layers: Layer[]
  index: number
}
export type Transition = ReturnType<typeof transition>

// One camera, clock and set of moving vertices for both renderers. Only the
// portion that blends two different lighting records needs a second pass.
export function transition(from: Scene, to: Scene) {
  const stage = morph(from.layers, to.layers)
  const { duration } = stage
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
      return {
        layers: stage.layers,
        mix: stage.sample(elapsed / duration),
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
