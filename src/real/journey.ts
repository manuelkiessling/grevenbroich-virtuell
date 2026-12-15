import './journey.css'
import { clamp, type Point } from '../math.ts'
import { raster, type Layer, type Orbit } from './render.ts'
import { gpu } from './gpu.ts'
import { survey } from './assets.ts'
import type { PlaceDetails } from '../domain/catalog.ts'
import { reconstruct } from './history.ts'

const poses: Record<string, () => Orbit> = {
  home: () => ({ yaw: -0.47, tilt: 0.54, zoom: 0.97, center: [-5, 4.2, 1] }),
  south: () => ({ yaw: -0.61, tilt: 0.25, zoom: 1.52, center: [-12, 7, 10] }),
  court: () => ({ yaw: -2.89, tilt: 0.47, zoom: 1.34, center: [-4, 5, -1] }),
  above: () => ({ yaw: 0, tilt: Math.PI / 2, zoom: 0.88, center: [-3, 0, 1] }),
}

export function travel(place: PlaceDetails) {
  const years = place.moments.map((m) => m.year)
  const dialog = document.querySelector<HTMLDialogElement>('#journey')!
  const get = (id: string) => dialog.querySelector<HTMLElement>('#' + id)!
  let canvas = dialog.querySelector<HTMLCanvasElement>('#live')!
  const slider = dialog.querySelector<HTMLInputElement>('#time')!
  const status = get('journey-loading')
  let draw: ReturnType<typeof raster>
  let accelerated = document.querySelector<HTMLCanvasElement>('#model')!.dataset.renderer === 'WebGL 2'
  if (accelerated) {
    try {
      draw = gpu(canvas)
      canvas.addEventListener('webglcontextlost', (event) => event.preventDefault())
      canvas.addEventListener('webglcontextrestored', () => {
        draw = gpu(canvas)
        changed()
      })
    } catch {
      const next = canvas.cloneNode() as HTMLCanvasElement
      canvas.replaceWith(next)
      canvas = next
      draw = raster(canvas)
      accelerated = false
    }
  } else draw = raster(canvas)
  canvas.dataset.renderer = accelerated ? 'WebGL 2' : 'CPU'
  let orbit = poses.home(),
    layers: Layer[] = []
  let raf = 0,
    timer = 0,
    flight = 0,
    version = 0,
    coarse = false
  function render() {
    raf = 0
    if (!dialog.open || !layers.length || dialog.classList.contains('loading')) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const movingPixels = accelerated ? 800000 : 205000
    const scale = Math.min(1.55, Math.sqrt((coarse ? movingPixels : 2200000) / (w * h)))
    draw(layers, orbit, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
    canvas.dataset.state = coarse ? 'moving' : 'still'
  }
  function changed() {
    coarse = true
    if (!raf) raf = requestAnimationFrame(render)
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      coarse = false
      if (!raf) raf = requestAnimationFrame(render)
    }, 160)
  }
  window.addEventListener('resize', () => {
    if (dialog.open) changed()
  })
  function rotate(x: number, y: number) {
    orbit.yaw += x
    orbit.tilt = clamp(orbit.tilt + y, 0.15, Math.PI / 2)
  }
  function pan(dx: number, dy: number) {
    const scale = orbit.zoom * Math.min(canvas.clientWidth / 75, canvas.clientHeight / 54)
    const x = dx / scale,
      z = dy / (scale * Math.max(0.35, Math.sin(orbit.tilt)))
    const c = Math.cos(orbit.yaw),
      s = Math.sin(orbit.yaw)
    orbit.center[0] = clamp(orbit.center[0] - x * c - z * s, -28, 22)
    orbit.center[2] = clamp(orbit.center[2] + x * s - z * c, -19, 23)
  }
  function zoom(ratio: number) {
    orbit.zoom = clamp(orbit.zoom * ratio, 0.73, 3.8)
    changed()
  }
  function pose(name: string) {
    cancelAnimationFrame(flight)
    const from = orbit,
      to = poses[name](),
      start = performance.now(),
      angle = to.yaw - from.yaw
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
    const fast = matchMedia('(prefers-reduced-motion: reduce)').matches
    function step(time: number) {
      const f = fast ? 1 : clamp((time - start) / 580, 0, 1)
      const t = f * f * (3 - 2 * f)
      orbit = {
        yaw: from.yaw + turn * t,
        tilt: from.tilt + (to.tilt - from.tilt) * t,
        zoom: from.zoom + (to.zoom - from.zoom) * t,
        center: from.center.map((v, i) => v + (to.center[i] - v) * t) as Point,
      }
      changed()
      if (f < 1) flight = requestAnimationFrame(step)
    }
    flight = requestAnimationFrame(step)
  }
  const pointers = new Map<number, [number, number]>()
  canvas.onpointerdown = (e) => {
    cancelAnimationFrame(flight)
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  }
  canvas.onpointermove = (e) => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const x = e.clientX,
      y = e.clientY,
      dx = x - prev[0],
      dy = y - prev[1]
    pointers.set(e.pointerId, [x, y])
    if (pointers.size === 2) {
      const [a, b] = [...pointers].find(([id]) => id !== e.pointerId)![1]
      const dist = Math.hypot(a - prev[0], b - prev[1])
      if (dist > 5) zoom(Math.hypot(x - a, y - b) / dist)
      pan(dx / 2, dy / 2)
    } else if (e.shiftKey || e.buttons > 1) pan(dx, dy)
    else rotate(-dx * 0.008, dy * 0.007)
    changed()
  }
  canvas.onlostpointercapture =
    canvas.onpointerup =
    canvas.onpointercancel =
      (e: PointerEvent) => pointers.delete(e.pointerId)
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onwheel = (e) => {
    e.preventDefault()
    cancelAnimationFrame(flight)
    zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode === 0 ? 0.0015 : 0.045), -0.5, 0.5)))
  }
  get('near').onclick = () => zoom(1.25)
  get('far').onclick = () => zoom(0.8)
  get('orbit-reset').onclick = () => pose('home')
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-pose]'))
    button.onclick = () => pose(button.dataset.pose!)
  dialog.onkeydown = (e) => {
    if (e.target === slider || e.altKey || e.metaKey || e.ctrlKey) return
    const keys: Record<string, () => void> = {
      ArrowLeft: () => rotate(-0.16, 0),
      ArrowRight: () => rotate(0.16, 0),
      ArrowUp: () => rotate(0, 0.1),
      ArrowDown: () => rotate(0, -0.1),
      '+': () => zoom(1.2),
      '-': () => zoom(1 / 1.2),
      '0': () => pose('home'),
    }
    if (!keys[e.key]) return
    e.preventDefault()
    cancelAnimationFrame(flight)
    keys[e.key]()
    changed()
  }
  const last = years.length - 1
  slider.max = String(last)
  for (const [i, y] of years.entries()) {
    const tick = document.createElement('i')
    get('ticks').append(tick)
    if (i % Math.ceil(last / 3) === 0 || i === last) {
      const label = document.createElement('span')
      label.style.left = (100 * i) / last + '%'
      label.textContent = String(y)
      get('stops').append(label)
    }
  }
  async function visit(index: number) {
    const current = ++version
    const moment = place.moments[index]
    const { year } = moment
    slider.value = String(index)
    canvas.dataset.state = 'loading'
    slider.setAttribute('aria-valuetext', String(year))
    dialog.style.setProperty('--pos', (index / last) * 100 + '%')
    get('date').textContent = String(year)
    get('quality').textContent = moment.kind === 'survey' ? '3D-Aufnahme' : 'Rekonstruktion'
    get('provenance').textContent = moment.provenance
    for (const [id, disabled] of [
      ['earlier', index === 0],
      ['later', index === last],
    ] as const)
      get(id).toggleAttribute('disabled', disabled)
    status.hidden = false
    status.textContent = 'Schlossplatz ' + year + ' wird geladen …'
    dialog.classList.add('loading')
    try {
      const data = await (moment.kind === 'survey' ? survey(place, moment) : reconstruct(place, moment))
      if (current !== version) return
      layers = data
      get('horizon').style.backgroundImage = 'url("' + layers[layers.length - 1].image.src + '")'
      dialog.dataset.era = year === 1909 ? 'sepia' : year < 1998 ? 'mono' : 'color'
      canvas.dataset.year = String(year)
      canvas.dataset.state = 'loading'
      dialog.classList.remove('loading')
      status.hidden = true
      changed()
    } catch {
      if (current === version) status.textContent = 'Aufnahme nicht verfügbar. Bitte ein anderes Jahr wählen.'
    }
  }
  slider.oninput = () => visit(slider.valueAsNumber)
  get('earlier').onclick = () => visit(slider.valueAsNumber - 1)
  get('later').onclick = () => visit(slider.valueAsNumber + 1)
  dialog.addEventListener('close', () => {
    version++
    pointers.clear()
    cancelAnimationFrame(flight)
    clearTimeout(timer)
    layers = []
    canvas.width = 1
  })
  return (view: string) => {
    dialog.showModal()
    orbit = poses[view]()
    visit(last)
  }
}
