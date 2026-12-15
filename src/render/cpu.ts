import { STRIDE, type Renderer } from './format.ts'
import { grain, GRAIN } from './grain.ts'

/** Orthographic scan conversion for machines without a WebGL context. One depth
 * buffer, no scene graph traversal, identical geometry and lightmap as the GPU. */
export function software(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!
  const stock = grain(),
    mask = GRAIN - 1
  let image: ImageData, depth: Float32Array, active: HTMLImageElement | undefined
  let light: Uint8Array
  return {
    name: 'CPU',
    dispose() {
      active = undefined
    },
    render(batch, frame, width, height) {
      if (!image || canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        image = ctx.createImageData(width, height)
        depth = new Float32Array(width * height)
      }
      const tw = batch.light.width,
        th = batch.light.height
      if (active !== batch.light) {
        const temp = document.createElement('canvas')
        temp.width = tw
        temp.height = th
        const surface = temp.getContext('2d')!
        surface.drawImage(batch.light, 0, 0)
        const rgba = surface.getImageData(0, 0, tw, th).data
        light = new Uint8Array(tw * th)
        for (let i = 0; i < light.length; i++) light[i] = rgba[4 * i]
        active = batch.light
      }
      const { origin: o, right: r, up: u, eye: e, pixels } = frame
      const v = batch.vertices,
        out = image.data
      depth.fill(-Infinity)
      out.fill(0)
      const p = new Float64Array(9)
      for (let i = 0; i < v.length; i += STRIDE * 3) {
        for (let j = 0; j < 3; j++) {
          const k = i + j * STRIDE
          const x = v[k] - o[0],
            y = v[k + 1] - o[1],
            z = v[k + 2] - o[2]
          p[j * 3] = width * 0.5 - 0.5 + pixels * (x * r[0] + y * r[1] + z * r[2])
          p[j * 3 + 1] = height * 0.5 - 0.5 - pixels * (x * u[0] + y * u[1] + z * u[2])
          p[j * 3 + 2] = x * e[0] + y * e[1] + z * e[2]
        }
        const x0 = p[0],
          y0 = p[1],
          a = p[3] - x0,
          b = p[4] - y0,
          c = p[6] - x0,
          d = p[7] - y0
        const det = a * d - b * c
        if (Math.abs(det) < 0.01) continue
        const yMin = Math.max(0, Math.ceil(Math.min(y0, p[4], p[7]))),
          yMax = Math.min(height - 1, Math.max(y0, p[4], p[7]))
        const xMin = Math.max(0, Math.ceil(Math.min(x0, p[3], p[6]))),
          xMax = Math.min(width - 1, Math.max(x0, p[3], p[6]))
        if (yMin > yMax || xMin > xMax) continue
        const ds = d / det,
          dt = -b / det,
          z1 = p[5] - p[2],
          z2 = p[8] - p[2]
        const du = v[i + STRIDE + 3] - v[i + 3],
          dv = v[i + STRIDE + 4] - v[i + 4]
        const eu = v[i + STRIDE * 2 + 3] - v[i + 3],
          ev = v[i + STRIDE * 2 + 4] - v[i + 4]
        const dsx = (v[i + STRIDE + 8] - v[i + 8]) * GRAIN,
          dsy = (v[i + STRIDE + 9] - v[i + 9]) * GRAIN
        const dtx = (v[i + STRIDE * 2 + 8] - v[i + 8]) * GRAIN,
          dty = (v[i + STRIDE * 2 + 9] - v[i + 9]) * GRAIN
        const red = v[i + 5],
          green = v[i + 6],
          blue = v[i + 7]
        for (let y = yMin; y <= yMax; y++) {
          let s = ds * (xMin - x0) - (c / det) * (y - y0),
            t = dt * (xMin - x0) + (a / det) * (y - y0)
          for (let x = xMin, j = y * width + x; x <= xMax; x++, j++, s += ds, t += dt) {
            if (s < -0.000001 || t < -0.000001 || s + t > 1.000001) continue
            const z = p[2] + s * z1 + t * z2
            if (z <= depth[j]) continue
            depth[j] = z
            const tx = (v[i + 3] + s * du + t * eu) * tw - 0.5,
              ty = (v[i + 4] + s * dv + t * ev) * th - 0.5
            const ix = tx | 0,
              iy = ty | 0,
              f = tx - ix,
              g = ty - iy,
              l = iy * tw + ix
            const value =
              (light[l] * (1 - f) + light[l + 1] * f) * (1 - g) +
              (light[l + tw] * (1 - f) + light[l + tw + 1] * f) * g
            const k = j * 4
            if (red === 0) {
              out[k] = 62
              out[k + 1] = 41
              out[k + 2] = 20
              out[k + 3] = value * 0.94
              continue
            }
            const gx = v[i + 8] * GRAIN + s * dsx + t * dtx,
              gy = v[i + 9] * GRAIN + s * dsy + t * dty
            const grain =
              (stock[(gy & mask) * GRAIN + (gx & mask)] - 128) * 0.098 +
              (stock[((gy * 0.37) & mask) * GRAIN + ((gx * 0.37) & mask)] - 128) * 0.103
            const shade = 28 + 0.97 * value + grain,
              inv = 255 - value
            out[k] = red * shade + inv * 0.006 + grain * 0.25
            out[k + 1] = green * shade + inv * 0.026 + grain * 0.25
            out[k + 2] = blue * shade + inv * 0.067 + grain * 0.25
            out[k + 3] = 255
          }
        }
      }
      ctx.putImageData(image, 0, 0)
    },
  }
}
