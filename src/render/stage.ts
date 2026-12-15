import { clamp } from '../math.ts'
import { city } from '../world/plate.ts'
import { frame, views, project } from './camera.ts'
import type { Renderer, Frame } from './format.ts'
import { webgl } from './gl.ts'
import { software } from './cpu.ts'
import { load } from './loader.ts'

export function stage(element: HTMLCanvasElement) {
  const params = new URLSearchParams(location.search)
  const startView = city.title
  const camera = views[startView]()
  const status = document.querySelector<HTMLElement>('#status')!

  const target = document.querySelector<HTMLElement>('#portal')!
  const locate = document.querySelector<HTMLElement>('#locate')!
  let renderer: Renderer
  let canvas = element
  function fallback() {
    const next = canvas.cloneNode() as HTMLCanvasElement
    canvas.replaceWith(next)
    canvas = next
    return software(next)
  }
  try {
    renderer =
      params.get('renderer') === 'cpu' ? software(canvas) : webgl(canvas, params.get('renderer') === 'gl')
  } catch {
    renderer = fallback()
  }

  let active: Awaited<ReturnType<typeof load>> | undefined
  load()
    .then((scene) => {
      active = scene
      invalidate()
    })
    .catch(() => {
      status.textContent = 'Das Modell konnte nicht geladen werden. Bitte die Seite neu laden.'
    })
  let scheduled = 0,
    settle = 0,
    moving = false,
    last = 0
  let maxPixels = renderer.name === 'CPU' ? 220000 : 690000
  let samples = 0,
    elapsed = 0
  function render() {
    scheduled = 0
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || document.hidden) return
    const budget = moving ? maxPixels : 3100000
    const ratio = Math.min(Math.max(1.45, devicePixelRatio), 2, Math.sqrt(budget / (w * h)))
    const width = Math.max(1, Math.round(w * ratio)),
      height = Math.max(1, Math.round(h * ratio))
    const view = frame(camera, width, height)
    if (!active) return
    const start = performance.now()
    const triangles = renderer.render(active.batches, view, width, height)
    const screen = frame(camera, w, h)
    const [x, y] = project(screen, [0, 2.4, 0])
    const left = w / 2 + x,
      top = h / 2 + y
    // Size the sign in CSS pixels. A lower render resolution while moving
    // must never change its size or make the text blink in and out.
    const scale = Math.min(camera.zoom / 0.35, screen.pixels / 16.5)
    const expanded = scale >= 1
    const diameter = 24 + 20 * clamp((scale - 0.1) / 0.9, 0, 1)
    const inset = expanded ? (w <= 620 ? 97 : 112) : diameter / 2
    target.hidden = left < 12 || left > w - 12 || top < 72 || top > h - 34
    target.style.setProperty('--diameter', diameter + 'px')
    target.classList.toggle('compact', !expanded)
    target.style.transform = 'translate(' + left + 'px,' + top + 'px)'
    target.style.setProperty('--shift', clamp(left, inset, w - inset) - left + 'px')
    const below = top < Math.min(175, h * 0.5)
    target.classList.toggle('below', below)
    target.style.setProperty('--space', Math.max(28, (below ? h - top : top) - (h < 501 ? 128 : 155)) + 'px')
    target.classList.toggle('close', camera.zoom > 0.75)
    locate.hidden = !target.hidden
    const ms = performance.now() - start
    const dt = start - last
    // Resizing the drawing buffer itself costs time. Adapt in steps, not each frame.
    if (moving && last && dt > 0 && dt < 500) {
      elapsed += Math.max(dt, ms)
      if (++samples === 6) {
        const mean = elapsed / samples
        if (mean > 38) maxPixels = Math.max(96000, maxPixels * 0.66)
        else if (mean < 21) maxPixels = Math.min(1050000, maxPixels * 1.22)
        elapsed = 0
        samples = 0
      }
    }
    last = moving ? start : 0
    status.hidden = true
    const display = document.querySelector('#metrics')
    if (display)
      display.textContent = [
        renderer.name,
        active.buildings.toLocaleString('de-DE') + ' Gebäudeobjekte',
        triangles.toLocaleString('de-DE') + ' sichtbare Dreiecke',
        width + ' × ' + height + ' px',
      ].join(' · ')
    canvas.dataset.scene = city.id
    canvas.dataset.renderer = renderer.name
    canvas.dataset.triangles = String(triangles)
    canvas.dataset.ready = moving ? 'moving' : 'still'
  }
  function invalidate() {
    if (!scheduled) scheduled = requestAnimationFrame(render)
  }
  function changed() {
    moving = true
    invalidate()
    clearTimeout(settle)
    settle = window.setTimeout(() => {
      moving = false
      invalidate()
    }, 175)
  }
  window.addEventListener('resize', changed)
  document.addEventListener('visibilitychange', invalidate)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    status.textContent = 'Die Grafik wird neu aufgebaut …'
    status.hidden = false
  })
  canvas.addEventListener('webglcontextrestored', () => {
    renderer = webgl(canvas, params.get('renderer') === 'gl')
    invalidate()
  })
  invalidate()
  // The comparison gets its own, one-off drawing in the orthophoto's
  // coordinate system. Never move or resize the interactive camera.
  function snapshot(target: HTMLCanvasElement, view: Frame) {
    if (!active) return false
    const engine = software(target)
    engine.render(active.batches, view, target.width, target.height)
    engine.dispose()
    return true
  }
  return { canvas, camera, changed, startView, snapshot }
}
