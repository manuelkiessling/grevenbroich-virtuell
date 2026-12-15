import './journey.css'
import { clamp, type Point } from '../math.ts'
import { raster, bounds, defaultDistance, travelOrbit, type Layer, type Orbit } from './render.ts'
import { gpu } from './gpu.ts'
import { focus } from './focus.ts'
import { model } from './architecture.ts'
import { navigation, panGround } from '../navigation.ts'
import type { PlaceDetails } from '../domain/catalog.ts'
import type { Scene, Transition } from './transition.ts'

const poses: Record<string, () => Orbit> = {
  home: () => ({ yaw: -0.43, tilt: 0.34, zoom: 1.03, center: [-5, 6.1, 2] }),
  south: () => ({ yaw: -0.71, tilt: 0.095, zoom: 1.55, center: [-16, 8.6, 15] }),
  court: () => ({ yaw: -2.77, tilt: 0.24, zoom: 1.35, center: [-3, 7, -1] }),
  above: () => ({ yaw: 0, tilt: Math.PI / 2, zoom: 0.88, center: [-3, 0, 1] }),
}

export function preload(place: PlaceDetails) {
  return model(place.models.at(-1)!.id)
}

export function travel(place: PlaceDetails) {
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
        const scale = Math.min(1.5, Math.sqrt((accelerated ? 780000 : 188000) / (w * h)))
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
    const movingPixels = accelerated ? 800000 : 165000
    const scale = Math.min(coarse ? 1.55 : 2, Math.sqrt((coarse ? movingPixels : 2200000) / (w * h)))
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
  const pixels = () => orbit.zoom * Math.min(canvas.clientWidth / 75, canvas.clientHeight / 54)
  function pan(dx: number, dy: number) {
    const scale = pixels()
    // Mouse drags track the façade. Forward motion is a separate dolly.
    orbit.center[1] = clamp(orbit.center[1] + (dy * Math.cos(orbit.tilt)) / scale, 0, 20)
    orbit.center = panGround(
      orbit.center,
      orbit.yaw,
      -dx / scale,
      (dy * Math.sin(orbit.tilt)) / scale,
      bounds,
    )
    changed()
  }
  function zoom(ratio: number, x = 0, y = 0) {
    const from = orbit.zoom
    orbit.zoom = clamp(from * ratio, 0.73, 5.2)
    const delta = 1 - orbit.zoom / from
    pan(delta * x, delta * y)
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
      orbit =
        f === 1
          ? to
          : {
              yaw: from.yaw + turn * t,
              distance: (from.distance ?? defaultDistance) * (1 - t) + (to.distance ?? defaultDistance) * t,
              tilt: from.tilt + (to.tilt - from.tilt) * t,
              zoom: from.zoom + (to.zoom - from.zoom) * t,
              center: from.center.map((v, i) => v + (to.center[i] - v) * t) as Point,
            }
      changed()
      if (f < 1) flight = requestAnimationFrame(step)
    }
    flight = requestAnimationFrame(step)
  }
  const stop = navigation(canvas, {
    enabled: () =>
      dialog.open && !document.querySelector('dialog[open]:not(#journey)') && !dialog.closest('[inert]'),
    travel(right, forward) {
      travelOrbit(orbit, right, forward, canvas.clientWidth, canvas.clientHeight)
      changed()
    },
    pan,
    zoom,
    rotate(x, y) {
      rotate(x, y)
      changed()
    },
    stopFlight: () => cancelAnimationFrame(flight),
  })
  canvas.ondblclick = (e) => {
    if (animation || canvas.dataset.state === 'loading') return
    const rect = canvas.getBoundingClientRect()
    const to = focus(layers, orbit, rect.width, rect.height, e.clientX - rect.left, e.clientY - rect.top)
    if (to) fly(to)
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
  const last = place.models.length - 1
  slider.max = String(last)
  for (const [i, building] of place.models.entries()) {
    ticks.append(document.createElement('i'))
    if (i % Math.max(1, Math.ceil(last / 3)) === 0 || i === last) {
      const label = document.createElement('span')
      label.style.left = (100 * i) / (last || 1) + '%'
      label.textContent = building.title
      get('stops').append(label)
    }
  }
  async function visit(index: number) {
    arrival = 0
    const current = ++version
    pending = true
    const building = place.models[index]
    const { id: key, year, title, provenance } = building
    dialog.dataset.model = key
    slider.value = String(index)
    canvas.dataset.state = 'loading'
    slider.setAttribute('aria-valuetext', year + ' · ' + title)
    dialog.style.setProperty('--pos', (index / (last || 1)) * 100 + '%')
    get('date').textContent = String(year)
    get('quality').textContent = 'Modell · ' + title
    get('provenance').textContent = provenance
    for (const [id, disabled] of [
      ['earlier', index === 0],
      ['later', index === last],
    ] as const)
      get(id).toggleAttribute('disabled', disabled)
    const animate = scene && !reduced.matches && key !== scene.key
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
          model(key),
          animate ? import('./transition.ts') : undefined,
        ])
        if (current !== version) return
        next = { key, index, layers: data }
        if (engine && scene) {
          motion = engine
          nextAnimation = motion.transition(scene, next)
        }
      }
      pending = false
      scene = next
      layers = next.layers
      animation = nextAnimation
      canvas.dataset.year = String(year)
      canvas.dataset.view = key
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
    stop()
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
    await visit(last)
    arrival = reduced.matches ? 0 : performance.now()
    await new Promise(requestAnimationFrame)
  }
}
