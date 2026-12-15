import { navigation } from './navigation.ts'
import { city } from './world/plate.ts'
import { clamp } from './math.ts'
import { views, move, travel, type Camera } from './render/camera.ts'

export function controls(el: HTMLCanvasElement, camera: Camera, draw: () => void) {
  const size = () => el.getBoundingClientRect()
  let tween = 0
  function rotate(x: number, y: number) {
    camera.yaw += x
    camera.elevation = clamp(camera.elevation + y, 0.13, Math.PI / 2)
    draw()
  }
  function pan(x: number, y: number) {
    move(camera, x, y, size().width, size().height)
    draw()
  }
  function zoom(factor: number, x = 0, y = 0) {
    const from = camera.zoom
    camera.zoom = clamp(from * factor, 0.045, 4)
    const delta = 1 - camera.zoom / from
    pan(delta * x, delta * y)
  }
  function go(view: string, dest = views[view]()) {
    cancelAnimationFrame(tween)
    const initial = { ...camera }
    el.dispatchEvent(new CustomEvent('view', { detail: view }))
    const start = performance.now()
    const delta = dest.yaw - camera.yaw
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    const instant = matchMedia('(prefers-reduced-motion: reduce)').matches
    function step(time: number) {
      const f = instant ? 1 : clamp((time - start) / 520, 0, 1),
        t = f * f * (3 - 2 * f)
      camera.yaw = initial.yaw + turn * t
      camera.elevation = initial.elevation + (dest.elevation - initial.elevation) * t
      camera.zoom = initial.zoom * Math.pow(dest.zoom / initial.zoom, t)
      camera.origin = panBetween(initial, dest, t)
      draw()
      if (f < 1) tween = requestAnimationFrame(step)
    }
    tween = requestAnimationFrame(step)
  }
  el.addEventListener('dblclick', (e) => {
    const rect = size(),
      x = e.offsetX - rect.width / 2,
      y = e.offsetY - rect.height / 2
    const target = { ...camera }
    move(target, -x, -y, rect.width, rect.height)
    target.zoom = Math.min(4, camera.zoom * 2.35)
    go('Freier Blick', target)
  })
  const actions: Record<string, () => void> = {
    left: () => rotate(-Math.PI / 8, 0),
    right: () => rotate(Math.PI / 8, 0),
    in: () => zoom(1.32),
    out: () => zoom(1 / 1.32),
    home: () => {
      go(city.title)
    },
  }
  const enabled = () => !el.closest('[inert]') && !document.querySelector('dialog[open]')
  const stop = navigation(el, {
    enabled,
    pan,
    rotate,
    zoom,
    overlay: document.querySelector<HTMLElement>('#portal')!,
    stopFlight: () => cancelAnimationFrame(tween),
    travel(right, forward) {
      travel(camera, right, forward, el.clientWidth, el.clientHeight)
      draw()
    },
  })
  const shortcuts: Record<string, string> = {
    '+': 'in',
    '=': 'in',
    '-': 'out',
    '0': 'home',
    Home: 'home',
  }
  function action(key: string) {
    cancelAnimationFrame(tween)
    actions[key]?.()
  }
  window.addEventListener('keydown', (e) => {
    if (!enabled() || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return
    if (shortcuts[e.key]) {
      e.preventDefault()
      action(shortcuts[e.key])
    }
  })
  return { go, action, stop }
}

// Interpolate in screen space as the scale changes. A point at the
// destination stays in frame throughout a long flight.
export function panBetween(from: Camera, to: Camera, t: number) {
  const k = to.zoom / from.zoom
  const q = Math.abs(k - 1) < 0.00001 ? t : (1 - k ** -t) / (1 - 1 / k)
  return to.origin.map((v, i) => from.origin[i] + (v - from.origin[i]) * q) as Camera['origin']
}
