import { camera, type Layer, type Orbit } from './render.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec2 coord;
uniform vec4 u,v,w;
out vec2 uv;
void main(){
  vec4 p=vec4(point,1.);
  float d=dot(w,p);
  gl_Position=vec4(dot(u,p),dot(v,p),d-2.,d);
  uv=coord;
}`
const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform float gain;
uniform bool terrain;
in vec2 uv;
out vec4 color;
void main(){
  vec2 edge=min(uv,1.-uv);
  float a=terrain?clamp(min(edge.x,edge.y)*8.,0.,1.):1.;
  color=vec4(texture(photo,uv).rgb*gain*a,a);
}`

/** Hardware path for the real scene only. CPU and GL share the exact
 * perspective camera, metric vertices and source texture coordinates. */
export function gpu(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) throw Error('WebGL fehlt')
  const program = gl.createProgram()!
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  const [u, v, w, gain, terrain] = ['u', 'v', 'w', 'gain', 'terrain'].map((s) =>
    gl.getUniformLocation(program, s),
  )
  const textures = new Map<HTMLImageElement | HTMLCanvasElement, WebGLTexture>()
  const buffers = new Map<Float32Array, WebGLBuffer>()
  let active: Layer[] = []
  return (layers: Layer[], pose: Orbit, width: number, height: number) => {
    if (active !== layers) {
      for (const [img, t] of textures)
        if (!layers.some((l) => (l.surface ?? l.image) === img)) {
          gl.deleteTexture(t)
          textures.delete(img)
        }
      for (const b of buffers.values()) gl.deleteBuffer(b)
      buffers.clear()
      for (const layer of layers) {
        const vertices = layer.vertices,
          image = layer.surface ?? layer.image
        const buffer = gl.createBuffer()!
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
        buffers.set(vertices, buffer)
        if (textures.has(image)) continue
        const tex = gl.createTexture()!
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.generateMipmap(gl.TEXTURE_2D)
        textures.set(image, tex)
      }
      active = layers
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const { x, y, z } = camera(pose, width, height)
    gl.uniform4fv(
      u,
      x.map((c) => (c * 2) / width),
    )
    gl.uniform4fv(
      v,
      y.map((c) => (-c * 2) / height),
    )
    gl.uniform4fv(w, z)
    for (const layer of layers) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.get(layer.vertices)!)
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0)
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12)
      gl.uniform1f(gain, layer.light ?? 1)
      gl.uniform1i(terrain, layer.terrain ? 1 : 0)
      gl.bindTexture(gl.TEXTURE_2D, textures.get(layer.surface ?? layer.image)!)
      gl.drawArrays(gl.TRIANGLES, 0, layer.vertices.length / 5)
    }
  }
}
