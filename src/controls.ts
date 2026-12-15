import { clamp } from './math.ts'
import { home, move, type Camera } from './render/camera.ts'

export const views: Record<string, () => Camera> = {
  'An der Erft': home,
  'Das Papierhaus': () => ({ yaw: 0.165, elevation: 0.369, zoom: 2.01, origin: [-1.52, 1.31, -0.87] }),
  'Auf der Brücke': () => ({ yaw: 0.314, elevation: 0.403, zoom: 2.98, origin: [2.38, 0.21, 0.507] }),
  'Das Papierboot': () => ({ yaw: 0.55, elevation: 0.356, zoom: 5.22, origin: [1.725, 0.055, 2.267] }),
}

export function controls(el: HTMLCanvasElement, camera: Camera, draw: () => void) {
  const pointers = new Map<number, [number, number]>()
  const size = () => el.getBoundingClientRect()
  let tween = 0
  function rotate(x: number, y: number) {
    camera.yaw += x
    camera.elevation = clamp(camera.elevation + y, 0.13, 1.53)
    draw()
  }
  function pan(x: number, y: number) {
    move(camera, x, y, size().width, size().height)
    draw()
  }
  function zoom(factor: number, x = 0, y = 0) {
    const from = camera.zoom
    camera.zoom = clamp(from * factor, 0.48, 6)
    const delta = 1 - camera.zoom / from
    pan(delta * x, delta * y)
  }
  function go(view: string) {
    const dest = views[view]()
    cancelAnimationFrame(tween)
    const initial = { ...camera }
    const start = performance.now()
    const delta = dest.yaw - camera.yaw
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    const instant = matchMedia('(prefers-reduced-motion: reduce)').matches
    function step(time: number) {
      const f = instant ? 1 : clamp((time - start) / 520, 0, 1),
        t = f * f * (3 - 2 * f)
      camera.yaw = initial.yaw + turn * t
      camera.elevation = initial.elevation + (dest.elevation - initial.elevation) * t
      camera.zoom = initial.zoom + (dest.zoom - initial.zoom) * t
      camera.origin = dest.origin.map(
        (v, i) => initial.origin[i] + (v - initial.origin[i]) * t,
      ) as Camera['origin']
      draw()
      if (f < 1) tween = requestAnimationFrame(step)
    }
    tween = requestAnimationFrame(step)
  }
  el.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(tween)
    el.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  })
  el.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId)
    if (!last) return
    const x = e.clientX,
      y = e.clientY
    pointers.set(e.pointerId, [x, y])
    const dx = x - last[0],
      dy = y - last[1]
    if (pointers.size === 2) {
      const [a, b] = [...pointers].find(([key]) => key !== e.pointerId)![1]
      const prev = Math.hypot(last[0] - a, last[1] - b)
      if (prev > 4)
        zoom(Math.hypot(x - a, y - b) / prev, (x + a - size().width) / 2, (y + b - size().height) / 2)
      pan(dx / 2, dy / 2)
    } else if (e.shiftKey || e.buttons === 2 || e.buttons === 4) pan(dx, dy)
    else rotate(-dx * 0.009, dy * 0.007)
  })
  el.addEventListener('contextmenu', (e) => e.preventDefault())
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    el.addEventListener(name, (e) => pointers.delete(e.pointerId))
  }
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      cancelAnimationFrame(tween)
      const scale = e.deltaMode === 0 ? 1 : 30
      zoom(
        Math.exp(-clamp(e.deltaY * scale * (e.ctrlKey ? 0.009 : 0.00155), -0.5, 0.5)),
        e.offsetX - size().width / 2,
        e.offsetY - size().height / 2,
      )
    },
    { passive: false },
  )
  el.addEventListener('dblclick', (e) =>
    zoom(1.55, e.offsetX - size().width / 2, e.offsetY - size().height / 2),
  )
  const actions: Record<string, () => void> = {
    left: () => rotate(-Math.PI / 8, 0),
    right: () => rotate(Math.PI / 8, 0),
    in: () => zoom(1.32),
    out: () => zoom(1 / 1.32),
    home: () => {
      go('An der Erft')
      el.dispatchEvent(new Event('resetview'))
    },
    up: () => rotate(0, 0.15),
    down: () => rotate(0, -0.15),
  }
  const shortcuts: Record<string, string> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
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
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
    if (shortcuts[e.key]) {
      e.preventDefault()
      action(shortcuts[e.key])
    }
  })
  return { go, action }
}
