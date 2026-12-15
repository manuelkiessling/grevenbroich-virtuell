import { type Finish, Wall } from './structure.ts'

function shutter(w: Wall, a: number, y: number, width: number, h: number, side: number) {
  w.site.element(
    'shutter',
    w.p(side < 0 ? a + width : a, y, 0.07),
    () => {
      w.box('shutter', a, y, width, h, 0.045, 0.112)
      const center = w.p(a + width / 2, y + h / 2, 0.119)
      for (const t of [y, y + h]) w.paint('white', [w.p(a, t, 0.119), w.p(a + width, t, 0.119), center])
      for (const ty of [y + 0.09, y + h - 0.12]) {
        w.box('iron', a + width / 2 - 0.038, ty, 0.076, 0.085, 0.118, 0.137)
        w.panel('iron', a + 0.04, ty + 0.02, width - 0.08, 0.026, 0.14)
      }
    },
    side,
  )
}

export function lights(
  w: Wall,
  cx: number,
  y: number,
  width: number,
  h: number,
  style: 'cross' | 'sash' | 'oak' | 'barred' | 'small',
  open = false,
) {
  const x = cx - width / 2,
    old = style === 'cross' || style === 'barred'
  const depth = old ? 0.34 : 0.22
  w.holes.push({ x, y, w: width, h, depth })
  // The pane closes the permanent reveal. The opening stays dark while
  // its frame, mullions and sill settle into place.
  w.panel(style === 'sash' ? 'pane' : 'glass', x, y, width, h, -depth)
  const split = y + h * (old ? 0.61 : 0.52)
  w.site.element(
    'window',
    w.p(cx, y + h / 2),
    () => {
      const frame: Finish = old ? 'stone' : style === 'sash' ? 'wine' : 'frame'
      const edge = old ? 0.113 : 0.078
      const sill = old ? 0.145 : 0.084
      // Stone jambs, sill and lintel have separate shadows.
      if (old) {
        for (const col of [x - edge, x + width]) w.box(frame, col, y, edge, h, 0, 0.056)
        w.box('stone', x - 0.19, y + h, width + 0.38, 0.138, 0, 0.09)
        for (let i = 0; i < 16; i++)
          w.panel(
            'arch',
            x - 0.15 + ((width + 0.3) * i) / 16,
            y + h + 0.14,
            (width + 0.3) / 16 - 0.011,
            0.19,
            0.012,
          )
      }
      w.box(old ? 'stone' : 'plinth', x - 0.12, y - sill, width + 0.24, sill, -0.14, 0.152)
      const glassEdge = -depth + 0.025
      const face = old ? -0.025 : -0.092
      const trim = old ? 'oak' : frame
      for (const col of [x, x + width - edge]) w.box(trim, col, y, edge, h, glassEdge, face)
      for (const row of [y, y + h - edge]) w.box(trim, x + edge, row, width - 2 * edge, edge, glassEdge, face)
      if (style !== 'small') w.box(frame, cx - edge / 2, y, edge, h, -depth, face + 0.043)
      if (style === 'cross' || style === 'oak' || (style === 'sash' && h > 2))
        w.box(frame, x, split, width, edge, -depth, face + 0.049)
      const bars = old ? 8 : style === 'oak' ? 4 : 0
      for (let i = 1; i < bars; i++) {
        if (i === bars / 2) continue
        w.panel(old ? 'iron' : 'frame', x + (width * i) / bars - 0.013, y, 0.026, h, glassEdge + 0.01)
      }
      if (style === 'cross' || style === 'oak') {
        const count = Math.ceil(h / (old ? 0.34 : 0.46))
        for (let i = 1; i < count; i++)
          w.panel(old ? 'iron' : 'frame', x, y + (h * i) / count, width, 0.025, glassEdge + 0.01)
      }
    },
    Math.atan2(w.normal[2], w.normal[0]),
  )
  if (open) {
    const sw = width * 0.48
    shutter(w, x - sw - 0.15, y - 0.018, sw, split - y + 0.052, -1)
    shutter(w, x + width + 0.15, y - 0.018, sw, split - y + 0.052, 1)
  }
}

export function entrance(w: Wall, x: number, base: number, width: number, h: number) {
  w.panel('door', x - width / 2, base, width, h, -0.39)
  w.site.element(
    'door',
    w.p(x, base),
    () => {
      const left = x - width / 2
      w.holes.push({ x: left, y: base, w: width, h, depth: 0.39 })
      w.box('stone', left - 0.19, base + h, width + 0.38, 0.2, 0, 0.115)
      for (const sign of [-1, 1]) {
        w.box('stone', x + (width + 0.16) * sign * 0.5 - 0.08, base, 0.16, h, 0, 0.08)
        for (let j = 0; j < 3; j++)
          w.box(
            'oak',
            x + sign * width * 0.25 - width * 0.19,
            base + 0.105 + (j * h) / 3,
            width * 0.38,
            h / 3 - 0.17,
            -0.39,
            -0.34,
          )
        w.box('lead', x + sign * 0.09 - 0.019, base + 1.05, 0.038, 0.27, -0.34, -0.29)
      }
    },
    Math.atan2(w.normal[2], w.normal[0]),
  )
}

// Blind pointed arches run around the head of the palas, directly below
// the eaves. Bridge each pair of piers with two little curved segments.
export function frieze(w: Wall, y: number, count: number) {
  const pitch = w.length / count,
    top = y + 0.98
  w.box('arch', 0, top, w.length, 0.18, 0, 0.185)
  for (let i = 0; i < count; i++) {
    const x = i * pitch
    w.box('arch', x, y, 0.116, 0.34, 0, 0.134)
    const p = (t: number, d: number) =>
      w.p(
        x + 0.116 + (pitch - 0.116) * t,
        y + 0.34 + 0.64 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) - 0.09 * Math.sin(t * Math.PI),
        d,
      )
    for (let j = 0; j < 6; j++) {
      const a = j / 6,
        b = (j + 1) / 6,
        u = p(a, 0.148),
        v = p(b, 0.148)
      w.paint('arch', [u, v, [v[0], top, v[2]], [u[0], top, u[2]]])
      w.paint('arch', [u, v, p(b, 0), p(a, 0)])
    }
  }
}
