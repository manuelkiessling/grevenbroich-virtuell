import { dot } from '../math.ts'
import { STRIDE, type Batch, type Renderer } from './format.ts'
import { variations } from './palette.ts'
import { grain, GRAIN } from './grain.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec2 lm;
uniform highp sampler2D tint;
layout(location=3) in vec2 grain;
layout(location=4) in vec4 tile;
uniform vec4 u,v,w;
out vec2 uv, paper;
out vec3 dye;
void main(){
  vec4 p = vec4(position,1.);
  p.xz=p.xz*tile.z+tile.xy;
  gl_Position = vec4(dot(p,u),dot(p,v),dot(p,w),1.);
  uv=lm; dye=texelFetch(tint,ivec2(gl_VertexID,int(tile.w)),0).rgb; paper=grain;
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv,paper;
in vec3 dye;
uniform sampler2D lightmap,stock;
out vec4 color;
void main(){
  float l = texture(lightmap,uv).r;
  if (dye.r == 0.) {
    color=vec4(.245,.159,.079,1.)*(l*.94);
  } else {
    float pulp=texture(stock,paper).r-.5;
    float tooth=texture(stock,paper*.37).r-.5;
    float t=.131*pulp+.117*tooth;
    vec3 bounced=vec3(.006,.026,.067)*(1.-l);
    color=vec4(dye*(.11+.97*l+t)+bounced+t*.25,1.);
  }
}`
export function webgl(canvas: HTMLCanvasElement, force = false): Renderer {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!gl) throw Error('WebGL 2 fehlt')
  // This decision stays on the device. Software GL is expensive on a two-core CPU.
  if (!force) {
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    if (
      info &&
      /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    ) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      throw Error('Software-WebGL')
    }
  }
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  gl.blendEquation(gl.MAX)
  const vbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  let offset = 0
  for (const [i, n] of [3, 2, 3, 2].entries()) {
    if (i === 2) {
      offset += n * 4
      continue
    }
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, offset)
    gl.enableVertexAttribArray(i)
    offset += n * 4
  }
  const instances = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, instances)
  gl.enableVertexAttribArray(4)
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 16, 0)
  gl.vertexAttribDivisor(4, 1)
  let offsets = new Float32Array(0)
  const palette = gl.createTexture()
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, palette)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.uniform1i(gl.getUniformLocation(program, 'tint'), 2)
  const fibre = gl.createTexture(),
    light = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, fibre)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, GRAIN, GRAIN, 0, gl.RED, gl.UNSIGNED_BYTE, grain())
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(gl.getUniformLocation(program, 'stock'), 1)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, light)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.uniform1i(gl.getUniformLocation(program, 'lightmap'), 0)
  const loc = ['u', 'v', 'w'].map((k) => gl.getUniformLocation(program, k))
  let active: Batch | undefined
  return {
    name: 'WebGL 2',
    render(batch, frame, width, height) {
      if (batch !== active) {
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
        const options = variations(batch.vertices)
        gl.bufferData(gl.ARRAY_BUFFER, batch.vertices, gl.STATIC_DRAW)
        // Each row contains the vertex colours of one variant. Shared geometry
        // and a per-instance palette index keep both passes to one draw each.
        const vertices = batch.vertices.length / STRIDE
        const packed = new Uint8Array(vertices * options.length * 4)
        let j = 0
        for (const v of options)
          for (let i = 5; i < v.length; i += STRIDE) {
            packed[j++] = Math.round(255 * v[i])
            packed[j++] = Math.round(255 * v[i + 1])
            packed[j++] = Math.round(255 * v[i + 2])
            packed[j++] = 255
          }
        gl.activeTexture(gl.TEXTURE2)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          vertices,
          options.length,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          packed,
        )
        gl.activeTexture(gl.TEXTURE0)
        gl.bindBuffer(gl.ARRAY_BUFFER, instances)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, batch.light)
        active = batch
      }
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gl.viewport(0, 0, width, height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const { right, up, eye, origin, pixels } = frame
      const scales = [(pixels * 2) / width, (pixels * 2) / height, -1 / 540]
      for (const [i, p] of [right, up, eye].entries()) {
        const s = scales[i]
        gl.uniform4f(loc[i], s * p[0], s * p[1], s * p[2], -dot(p, origin) * s)
      }
      const count = batch.vertices.length / STRIDE
      const n = frame.tiles.length
      if (!n) return
      if (offsets.length < n * 4) offsets = new Float32Array(n * 4)
      let k = 0
      for (let j = n - 1; j >= 0; j--) {
        const t = frame.tiles[j]
        offsets[k++] = t.x
        offsets[k++] = t.z
        offsets[k++] = t.turn
        offsets[k++] = t.palette
      }
      gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.DYNAMIC_DRAW, 0, k)
      gl.disable(gl.BLEND)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, count - 6, n)
      // The final two triangles receive shadows. MAX on premultiplied colours
      // avoids both coplanar depth fighting and darkening overlapping shadows.
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.drawArraysInstanced(gl.TRIANGLES, count - 6, 6, n)
      gl.depthMask(true)
    },
    dispose() {
      gl.deleteBuffer(vbo)
      gl.deleteBuffer(instances)
      gl.deleteTexture(light)
      gl.deleteTexture(palette)
      gl.deleteTexture(fibre)
      gl.deleteProgram(program)
    },
  }
}
