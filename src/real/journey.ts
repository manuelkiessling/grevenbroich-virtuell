import './journey.css'
import { clamp, type Point } from '../math.ts'
import { raster, type Layer, type Orbit } from './render.ts'
import { gpu } from './gpu.ts'
import { focus } from './focus.ts'
import { model } from './architecture.ts'
import { survey } from './assets.ts'
import type { PlaceDetails } from '../domain/catalog.ts'
import type { Scene, Transition } from './transition.ts'
import { reconstruct } from './history.ts'

const poses: Record<string, () => Orbit> = {
  home: () => ({ yaw: -0.43, tilt: 0.34, zoom: 1.03, center: [-5, 6.1, 2] }),
  south: () => ({ yaw: -0.71, tilt: 0.095, zoom: 1.55, center: [-16, 8.6, 15] }),
  court: () => ({ yaw: -2.77, tilt: 0.24, zoom: 1.35, center: [-3, 7, -1] }),
  above: () => ({ yaw: 0, tilt: Math.PI / 2, zoom: 0.88, center: [-3, 0, 1] }),
}

export function preload(place: PlaceDetails) {
  const latest = place.moments.at(-1)!
  const building = place.models.find((m) => m.years.includes(latest.year))
  return building ? model(building.id) : undefined
}

export function travel(place: PlaceDetails) {
  const years = place.moments.map((m) => m.year)
  const dialog = document.querySelector<HTMLDialogElement>('#journey')!
  const get = (id: string) => dialog.querySelector<HTMLElement>('#' + id)!
  let canvas = dialog.querySelector<HTMLCanvasElement>('#live')!
  const slider = dialog.querySelector<HTMLInputElement>('#time')!
  const status = get('journey-loading')
  const ticks = get('ticks')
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
  const overlay = document.createElement('canvas')
  overlay.id = 'records-blend'
  overlay.hidden = true
  overlay.setAttribute('aria-hidden', 'true')
  canvas.after(overlay)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let scene: Scene | undefined
  let pending = false
  let animation: Transition | undefined
  let motion: typeof import('./transition.ts') | undefined
  let raf = 0,
    timer = 0,
    flight = 0,
    version = 0,
    coarse = false
  let arrival = 0
  function render(now: number) {
    raf = 0
    if (!dialog.open || !layers.length || pending) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    if (animation && !reduced.matches) {
      const frame = animation.frame(now)
      if (!frame.done) {
        const scale = Math.min(1.5, Math.sqrt((accelerated ? 780000 : detailed ? 188000 : 255000) / (w * h)))
        motion!.paint(
          canvas,
          overlay,
          draw,
          orbit,
          Math.max(1, Math.round(w * scale)),
          Math.max(1, Math.round(h * scale)),
          frame,
        )
        ticks.classList.add('playing')
        ticks.style.setProperty('--cursor', (100 * frame.index) / (last || 1) + '%')
        canvas.dataset.state = 'morphing'
        canvas.dataset.progress = frame.progress.toFixed(4)
        raf = requestAnimationFrame(render)
        return
      }
    }
    stopMorph()
    // Start near orthographic. Increase the perspective while keeping
    // the scale of the focus plane fixed as the paper fades away.
    const t = reduced.matches ? 1 : clamp((now - arrival) / 620, 0, 1)
    const entering = arrival > 0 && t < 1
    if (entering) {
      coarse = true
      raf = requestAnimationFrame(render)
    } else if (arrival) {
      arrival = 0
      coarse = false
    }
    const movingPixels = accelerated ? 800000 : detailed ? 165000 : 205000
    const scale = Math.min(
      detailed && !coarse ? 2 : 1.55,
      Math.sqrt((coarse ? movingPixels : 2200000) / (w * h)),
    )
    draw(
      layers,
      entering ? { ...orbit, perspective: 0.15 + 0.85 * t * t * (3 - 2 * t) } : orbit,
      Math.max(1, Math.round(w * scale)),
      Math.max(1, Math.round(h * scale)),
      coarse,
    )
    canvas.dataset.state = coarse ? 'moving' : 'still'
  }
  function stopMorph() {
    animation = undefined
    overlay.hidden = true
    if (canvas.dataset.progress) {
      ticks.classList.remove('playing')
      ticks.style.removeProperty('--cursor')
      delete canvas.dataset.progress
    }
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
    orbit.tilt = clamp(orbit.tilt + y, 0.035, Math.PI / 2)
  }
  function pan(dx: number, dy: number) {
    const scale = orbit.zoom * Math.min(canvas.clientWidth / 75, canvas.clientHeight / 54)
    const x = dx / scale,
      z = (dy * Math.sin(orbit.tilt)) / scale
    // Drag in the image plane, also along the façade at street level.
    orbit.center[1] = clamp(orbit.center[1] + (dy * Math.cos(orbit.tilt)) / scale, 0, 20)
    const c = Math.cos(orbit.yaw),
      s = Math.sin(orbit.yaw)
    orbit.center[0] = clamp(orbit.center[0] - x * c - z * s, -28, 22)
    orbit.center[2] = clamp(orbit.center[2] + x * s - z * c, -19, 23)
  }
  function zoom(ratio: number) {
    orbit.zoom = clamp(orbit.zoom * ratio, 0.73, 5.2)
    changed()
  }
  function pose(name: string) {
    fly(poses[name]())
  }
  function fly(to: Orbit) {
    cancelAnimationFrame(flight)
    const from = orbit,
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
  canvas.ondblclick = (e) => {
    if (animation || canvas.dataset.state === 'loading') return
    const rect = canvas.getBoundingClientRect()
    const to = focus(layers, orbit, rect.width, rect.height, e.clientX - rect.left, e.clientY - rect.top)
    if (to) fly(to)
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onwheel = (e) => {
    e.preventDefault()
    cancelAnimationFrame(flight)
    zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode === 0 ? 0.0015 : 0.045), -0.5, 0.5)))
  }
  get('near').onclick = () => {
    cancelAnimationFrame(flight)
    zoom(1.25)
  }
  get('far').onclick = () => {
    cancelAnimationFrame(flight)
    zoom(0.8)
  }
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
  let detailed = true
  let selected = years[years.length - 1]
  let last = 0
  function timeline(detail: boolean) {
    detailed = detail
    const labels = detail ? place.models.map((m) => m.title) : years.map(String)
    last = labels.length - 1
    slider.max = String(last)
    slider.setAttribute('aria-label', detail ? 'Bauzustand' : 'Aufnahmejahr')
    for (const [id, title] of [
      ['earlier', detail ? 'Früherer Bauzustand' : 'Frühere Aufnahme'],
      ['later', detail ? 'Späterer Bauzustand' : 'Spätere Aufnahme'],
    ]) {
      const button = get(id)
      button.title = title
      button.setAttribute('aria-label', button.title)
    }
    get('detail-view').setAttribute('aria-pressed', String(detail))
    get('photo-view').setAttribute('aria-pressed', String(!detail))
    ticks.replaceChildren()
    get('stops').replaceChildren()
    for (const [i, y] of labels.entries()) {
      ticks.append(document.createElement('i'))
      if (i % Math.max(1, Math.ceil(last / 3)) === 0 || i === last) {
        const label = document.createElement('span')
        label.style.left = (100 * i) / (last || 1) + '%'
        label.textContent = y
        get('stops').append(label)
      }
    }
    // Preserve the actual comparison year on round trips, even when several
    // photographs share one model. Only moving to another era selects its anchor.
    return visit(
      detail ? place.models.findIndex((m) => m.years.includes(selected)) : years.indexOf(selected),
      false,
    )
  }
  get('detail-view').onclick = () => timeline(true)
  get('photo-view').onclick = () => timeline(false)
  async function visit(index: number, timeChange = true) {
    arrival = 0
    const current = ++version
    pending = true
    const building = detailed ? place.models[index] : undefined
    if (building) {
      if (!building.years.includes(selected)) selected = building.year
      dialog.dataset.model = building.id
    } else {
      selected = years[index]
      delete dialog.dataset.model
    }
    const moment = place.moments[years.indexOf(selected)]
    const { year } = moment
    slider.value = String(index)
    canvas.dataset.state = 'loading'
    slider.setAttribute('aria-valuetext', building?.title ?? String(year))
    dialog.style.setProperty('--pos', (index / (last || 1)) * 100 + '%')
    get('date').textContent = String(year)
    get('quality').textContent = building
      ? 'Modell · ' + building.title
      : moment.kind === 'survey'
        ? '3D-Aufnahme'
        : 'Rekonstruktion'
    get('provenance').textContent = building?.provenance ?? moment.provenance
    for (const [id, disabled] of [
      ['earlier', index === 0],
      ['later', index === last],
    ] as const)
      get(id).toggleAttribute('disabled', disabled)
    const key = building?.id ?? 'photo-' + year
    const animate = timeChange && scene && !reduced.matches && key !== scene.key
    // Keep the last complete view visible on a cold fetch. A fast reversal
    // uses the current pose and the same two immutable endpoint scenes.
    const flip = animate && animation && (animation.from.key === key || animation.to.key === key)
    const loading = window.setTimeout(() => {
      if (current === version && canvas.dataset.state === 'loading') {
        status.hidden = false
        status.textContent = 'Schlossplatz ' + year + ' wird geladen …'
      }
    }, 350)
    status.hidden = true
    try {
      let next: Scene
      let nextAnimation: Transition | undefined
      if (flip && animation) {
        next = animation.from.key === key ? animation.from : animation.to
        animation.aim(key)
        nextAnimation = animation
      } else {
        const [data, engine] = await Promise.all([
          building
            ? model(building.id)
            : moment.kind === 'survey'
              ? survey(place, moment)
              : reconstruct(place, moment),
          animate ? import('./transition.ts') : undefined,
        ])
        if (current !== version) return
        const epoch = place.models.find((m) => m.years.includes(year))
        next = { key, index, layers: data, epoch: epoch?.id }
        if (!building && moment.kind === 'survey' && epoch) {
          const nearest = place.moments
            .filter((m) => m.kind === 'reconstruction' && epoch.years.includes(m.year))
            .sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year))[0]
          if (nearest?.kind === 'reconstruction') next.proxy = () => reconstruct(place, nearest)
        }
        if (engine && scene) {
          motion = engine
          nextAnimation = await motion.transition(scene, next)
        }
        if (current !== version) return
      }
      pending = false
      scene = next
      layers = next.layers
      animation = nextAnimation
      get('horizon').style.backgroundImage = building
        ? ''
        : 'url("' + layers[layers.length - 1].image.src + '")'
      dialog.dataset.era = building ? 'color' : year === 1909 ? 'sepia' : year < 1998 ? 'mono' : 'color'
      canvas.dataset.year = String(year)
      canvas.dataset.view = building?.id ?? 'photo'
      canvas.dataset.state = 'loading'
      status.hidden = true
      changed()
    } catch {
      if (current === version) {
        pending = false
        if (animation) changed()
        status.hidden = false
        status.textContent = 'Ansicht nicht verfügbar. Bitte erneut wählen.'
        canvas.dataset.state = 'error'
      }
    } finally {
      clearTimeout(loading)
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
    scene = undefined
    stopMorph()
    cancelAnimationFrame(raf)
    raf = 0
    overlay.width = 1
    canvas.width = 1
  })
  return async (pose: Orbit) => {
    dialog.showModal()
    orbit = pose
    selected = years[years.length - 1]
    get('technique').hidden = !place.models.length
    await timeline(!!place.models.length)
    arrival = reduced.matches ? 0 : performance.now()
    await new Promise(requestAnimationFrame)
  }
}
