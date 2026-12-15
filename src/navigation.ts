import { clamp, type Point } from './math.ts'

/** Camera-local movement on the ground, independent of elevation. */
export function panGround(
  center: Point,
  yaw: number,
  right: number,
  forward: number,
  bounds: readonly [number, number, number, number],
): Point {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const [west, north, east, south] = bounds
  return [
    clamp(center[0] + c * right - s * forward, west, east),
    center[1],
    clamp(center[2] - s * right - c * forward, north, south),
  ]
}

// A dolly changes the distance along the optical axis, retaining its pivot.
// Multiplicative motion makes a backward step undo a forward step at any scale.
export const approachFactor = (forward: number) => Math.exp(forward / 300)

export function macPlatform(platform: string) {
  return /Mac|iPhone|iPad|iPod/i.test(platform)
}

type Vector = (x: number, y: number) => void
type Actions = {
  enabled: () => boolean
  stopFlight: () => void
  travel: Vector
  pan: Vector
  rotate: Vector
  zoom: (factor: number, x: number, y: number) => void
  overlay?: HTMLElement
}

// Presses move immediately, then continue at a fixed speed independent of
// the system's key repeat rate. Distances are CSS pixels at the focal plane.
function keyboard({ enabled, stopFlight, travel, rotate }: Actions) {
  const keys = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'])
  const held = new Set<string>()
  const down = (letter: string, arrow: string) => Number(held.has(letter) || held.has(arrow))
  const speed = 260,
    step = 16
  let frame = 0,
    last = 0,
    turn = false
  function stop() {
    cancelAnimationFrame(frame)
    held.clear()
  }
  function move(distance: number) {
    const right = down('d', 'arrowright') - down('a', 'arrowleft')
    const forward = down('w', 'arrowup') - down('s', 'arrowdown')
    const length = Math.hypot(right, forward)
    if (!length) return
    const scale = distance / length
    if (turn) rotate(right * scale * 0.006, forward * scale * 0.004)
    else travel(right * scale, forward * scale)
  }
  function tick(now: number) {
    if (!enabled()) return stop()
    if (now > last) {
      move((speed * Math.min(now - last, 80)) / 1000)
      last = now
    }
    frame = requestAnimationFrame(tick)
  }
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return stop()
    turn = event.shiftKey
    const key = event.key.toLowerCase()
    if (!keys.has(key) || event.defaultPrevented || event.isComposing || !enabled()) return
    const target = event.target
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.matches('select,textarea,input:not([type=range])') ||
        (target.matches('input') && key.startsWith('arrow')))
    )
      return
    event.preventDefault()
    if (event.repeat || held.has(key)) return
    held.add(key)
    if (held.size === 1) {
      stopFlight()
      move(step)
      last = performance.now() + (1000 * step) / speed
      frame = requestAnimationFrame(tick)
    }
  })
  window.addEventListener('keyup', (event) => {
    turn = event.shiftKey
    if (held.delete(event.key.toLowerCase()) && !held.size) stop()
  })
  document.addEventListener('focusin', stop)
  return stop
}

export function navigation(canvas: HTMLCanvasElement, actions: Actions) {
  const { stopFlight, pan, rotate, zoom } = actions
  const stopKeys = keyboard(actions)
  const mac = macPlatform(navigator.platform)
  const pointers = new Map<number, [number, number]>()
  function stop() {
    stopKeys()
    pointers.clear()
    stopFlight()
  }
  window.addEventListener('blur', stop)
  document.addEventListener('visibilitychange', stop)
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    stopKeys()
    stopFlight()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => pointers.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    const last = pointers.get(e.pointerId)
    if (!last) return
    const x = e.clientX,
      y = e.clientY,
      dx = x - last[0],
      dy = y - last[1]
    pointers.set(e.pointerId, [x, y])
    if (pointers.size === 2) {
      const [a, b] = [...pointers].find(([id]) => id !== e.pointerId)![1]
      const u = last[0] - a,
        v = last[1] - b,
        s = x - a,
        t = y - b
      const before = Math.hypot(u, v),
        after = Math.hypot(s, t)
      if (Math.min(before, after) < 8) return
      const rect = canvas.getBoundingClientRect()
      zoom(after / before, (x + a - rect.width) / 2 - rect.left, (y + b - rect.height) / 2 - rect.top)
      // Both fingers sliding vertically tilt the view. Twist rotates it.
      rotate(Math.atan2(u * t - v * s, u * s + v * t), dy * 0.0035)
      pan(dx / 2, 0)
    } else if (pointers.size === 1) {
      if (e.shiftKey || (mac ? e.metaKey : e.ctrlKey) || e.buttons & 6) rotate(-dx * 0.008, dy * 0.007)
      else pan(dx, dy)
    }
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    stopFlight()
    const scale = e.deltaMode === 0 ? 1 : 30
    const rect = canvas.getBoundingClientRect()
    zoom(
      Math.exp(-clamp(e.deltaY * scale * (e.ctrlKey ? 0.009 : 0.00155), -0.5, 0.5)),
      e.clientX - rect.left - rect.width / 2,
      e.clientY - rect.top - rect.height / 2,
    )
  }
  canvas.addEventListener('wheel', wheel, { passive: false })
  actions.overlay?.addEventListener('wheel', wheel, { passive: false })
  return stop
}
