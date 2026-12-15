import { visible, reference } from '../world/grid.ts'
import { study, schloss } from '../world/plate.ts'
import { detailFor, frame, views } from './camera.ts'
import { STRIDE, type Batch, type Renderer, type Frame } from './format.ts'
import { webgl } from './gl.ts'
import { software } from './cpu.ts'
import { load } from './loader.ts'

export function stage(element: HTMLCanvasElement) {
  const params = new URLSearchParams(location.search)
  const startView = params.get('view') === 'stadt' ? 'Papierstadt' : schloss.title
  const camera = views[startView]()
  const status = document.querySelector<HTMLElement>('#status')!
  const batches = new Map<string, Promise<Batch>>()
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

  let active: Batch | undefined
  let requested = '',
    scene = '',
    desired = -1,
    scheduled = 0,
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
    view.moving = moving
    const place = camera.place
    const id = place?.id ?? study.id
    if (scene !== id) {
      scene = id
      desired = -1
      active = undefined
      canvas.dataset.ready = 'loading'
      status.textContent = 'Das Papiermodell wird aufgebaut …'
      status.hidden = false
    }
    // A real place has one mesh, fixed detail and no grid or palette variants.
    view.tiles = place ? [reference] : visible(view, width, height, !!camera.single)
    const level = place
      ? 2
      : detailFor(frame(camera, w, h).pixels * Math.min(1.65, devicePixelRatio), desired)
    if (desired !== level) {
      desired = level
      const key = id + '-' + level
      requested = key
      if (!batches.has(key)) batches.set(key, load(id, level))
      batches
        .get(key)!
        .then((batch) => {
          if (key !== requested) return
          active = { ...batch, unique: !!place }
          invalidate()
        })
        .catch(() => {
          batches.delete(key)
          if (key !== requested) return
          desired = -1
          status.textContent = 'Das Modell konnte nicht geladen werden. Bitte die Seite neu laden.'
          status.hidden = false
        })
    }
    if (!active) return
    const start = performance.now()
    renderer.render(active, view, width, height)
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
        view.tiles.length === 1 ? '1 Platte' : view.tiles.length.toLocaleString('de-DE') + ' Platten',
        place ? 'Feste Detailstufe' : 'Stufe ' + (active.detail + 1) + '/3',
        ((active.vertices.length * view.tiles.length) / (3 * STRIDE)).toLocaleString('de-DE') + ' Dreiecke',
        width + ' × ' + height + ' px',
      ].join(' · ')
    canvas.dataset.scene = id
    canvas.dataset.tiles = String(view.tiles.length)
    canvas.dataset.renderer = renderer.name
    canvas.dataset.detail = String(active.detail)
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
    if (!active?.unique) return false
    const engine = software(target)
    engine.render(active, view, target.width, target.height)
    engine.dispose()
    return true
  }
  return { canvas, camera, changed, startView, snapshot }
}
