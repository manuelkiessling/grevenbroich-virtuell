import { dot } from '../math.ts'
import { STRIDE, ranges, type Batch, type Renderer } from './format.ts'
import { grain, GRAIN } from './grain.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec2 lm;
layout(location=2) in vec3 base;
layout(location=3) in vec2 grain;
uniform vec4 u,v,w;
out vec2 uv, paper;
out vec3 dye;
void main(){
  vec4 p = vec4(position,1.);
  gl_Position = vec4(dot(p,u),dot(p,v),dot(p,w),1.);
  uv=lm; dye=base; paper=grain;
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv,paper;
in vec3 dye;
uniform sampler2D lightmap,stock;
out vec4 color;
void main(){
  vec3 l = texture(lightmap,uv).rgb;
  if (dye.r == 0.) {
    color=vec4(.245,.159,.079,1.)*(l.r*.94);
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
  if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 3100) throw Error('Stadtplan zu groß für diese Grafikkarte')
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
  const resources = new Map<Batch, { vbo: WebGLBuffer; light: WebGLTexture }>()
  const fibre = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, fibre)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, GRAIN, GRAIN, 0, gl.RED, gl.UNSIGNED_BYTE, grain())
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(gl.getUniformLocation(program, 'stock'), 1)
  gl.activeTexture(gl.TEXTURE0)

  gl.uniform1i(gl.getUniformLocation(program, 'lightmap'), 0)
  const loc = ['u', 'v', 'w'].map((k) => gl.getUniformLocation(program, k))
  return {
    name: 'WebGL 2',
    render(batches, frame, width, height) {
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

      let triangles = 0
      for (const batch of batches) {
        let res = resources.get(batch)
        if (!res) {
          res = { vbo: gl.createBuffer()!, light: gl.createTexture()! }
          resources.set(batch, res)
          gl.bindBuffer(gl.ARRAY_BUFFER, res.vbo)
          gl.bufferData(gl.ARRAY_BUFFER, batch.vertices, gl.STATIC_DRAW)
          gl.bindTexture(gl.TEXTURE_2D, res.light)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, batch.light)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        } else {
          gl.bindBuffer(gl.ARRAY_BUFFER, res.vbo)
          gl.bindTexture(gl.TEXTURE_2D, res.light)
        }
        let offset = 0
        for (const [i, n] of [3, 2, 3, 2].entries()) {
          gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, offset)
          gl.enableVertexAttribArray(i)
          offset += n * 4
        }
        for (const { start, count } of ranges(batch, frame, width, height)) {
          gl.drawArrays(gl.TRIANGLES, start, count)
          triangles += count / 3
        }
      }
      return triangles
    },
    dispose() {
      for (const { vbo, light } of resources.values()) {
        gl.deleteBuffer(vbo)
        gl.deleteTexture(light)
      }
      gl.deleteTexture(fibre)
      gl.deleteProgram(program)
    },
  }
}
