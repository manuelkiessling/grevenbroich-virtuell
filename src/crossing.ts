import { clamp, type Point } from './math.ts'
import { panBetween } from './controls.ts'
import type { Camera } from './render/camera.ts'
import type { Orbit } from './real/render.ts'

// Match screen metres at the plane of focus. Paper uses 8 metres per
// model unit, the perspective camera has a 75 x 54 metre reference frame.
export function approach(camera: Camera, w: number, h: number) {
  const ratio = Math.min(w / 13.6, h / 9.48) / 8 / Math.min(w / 75, h / 54)
  const zoom = clamp(camera.zoom * ratio, 1.04, 2.55)
  const [x, , z] = camera.origin
  const focused = camera.zoom > 0.9 && Math.abs(x) < 4 && Math.abs(z) < 3.5
  const center: Point = focused ? (camera.origin.map((n) => n * 8) as Point) : [-5, 6.1, 2]
  const orbit: Orbit = { yaw: camera.yaw, tilt: camera.elevation, zoom, center }
  const target: Camera = { ...camera, zoom: zoom / ratio, origin: center.map((n) => n / 8) as Point }
  return { target, orbit }
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function crossing(canvas: HTMLCanvasElement, camera: Camera, draw: () => void, stop: () => void) {
  const main = document.querySelector('main')!
  const modal = document.querySelector<HTMLDialogElement>('#journey')!
  const waiting = document.querySelector<HTMLElement>('#flight')!
  const cancel = waiting.querySelector('button')!
  const error = document.querySelector<HTMLElement>('#failed')!
  let dismiss = 0
  let busy = false
  function fly(to: Camera, ms: number, signal?: AbortSignal) {
    const from = { ...camera }
    const start = performance.now()
    return new Promise<void>((resolve) => {
      function update(now: number) {
        if (signal?.aborted) return resolve()
        const f = reduced() ? 1 : clamp((now - start) / ms, 0, 1)
        const t = f * f * (3 - 2 * f)
        camera.zoom = from.zoom * (to.zoom / from.zoom) ** t
        camera.origin = panBetween(from, to, t)
        if (f === 1) Object.assign(camera, to)
        draw()
        if (f < 1) requestAnimationFrame(update)
        else requestAnimationFrame(() => resolve())
      }
      requestAnimationFrame(update)
    })
  }
  function fade(out: boolean) {
    if (reduced()) return Promise.resolve()
    return modal.animate(
      { opacity: out ? [1, 0] : [0, 1] },
      { duration: out ? 330 : 510, easing: 'ease-in-out' },
    ).finished
  }
  let closing = false
  async function leave(e: Event) {
    e.preventDefault()
    if (closing) return
    closing = true
    await fade(true)
    modal.close()
    closing = false
  }
  modal.addEventListener('cancel', leave)
  modal.querySelector('form')!.addEventListener('submit', leave)
  return async (prepare: () => Promise<(pose: Orbit) => Promise<void>>) => {
    if (busy) return
    busy = true
    stop()
    clearTimeout(dismiss)
    error.hidden = true
    const saved = { ...camera }
    const { target, orbit } = approach(saved, canvas.clientWidth, canvas.clientHeight)
    const duration = clamp(470 + 300 * Math.log(target.zoom / saved.zoom), 340, 1450)
    main.inert = true
    main.classList.add('crossing')
    const controller = new AbortController()
    const { signal } = controller
    const cancelled = new Promise<undefined>((resolve) =>
      signal.addEventListener('abort', () => resolve(undefined)),
    )
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') controller.abort()
    }
    window.addEventListener('keydown', escape)
    cancel.onclick = () => controller.abort()
    const loading = window.setTimeout(
      () => {
        waiting.hidden = false
      },
      reduced() ? 250 : duration + 180,
    )
    function finishLoading() {
      clearTimeout(loading)
      window.removeEventListener('keydown', escape)
      waiting.hidden = true
      cancel.onclick = null
    }
    let failed = false
    try {
      const flight = fly(target, duration, signal)
      // Preload while flying. A cancelled download can still warm the cache,
      // but only the active flight may open the dialog.
      const open = await Promise.race([prepare().catch(() => undefined), cancelled])
      await flight
      if (signal.aborted) return
      if (!open) throw Error('Zeitreise nicht verfügbar')
      finishLoading()
      const closed = new Promise<void>((resolve) =>
        modal.addEventListener('close', () => resolve(), { once: true }),
      )
      modal.style.opacity = '0'
      await open(orbit)
      modal.style.opacity = ''
      main.inert = false
      if (modal.open && !closing) void fade(false)
      await closed
    } catch {
      if (modal.open) modal.close()
      failed = true
    } finally {
      finishLoading()
      main.inert = true
      await fly(saved, duration * 0.8)
      main.classList.remove('crossing')
      main.inert = false
      busy = false
      document.querySelector<HTMLElement>('#jump')!.focus({ preventScroll: true })
      if (failed) {
        error.hidden = false
        dismiss = window.setTimeout(() => {
          error.hidden = true
        }, 5500)
      }
    }
  }
}
