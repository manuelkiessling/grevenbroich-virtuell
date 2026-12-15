import { reflection, camera, type Layer, type Orbit } from './render.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec2 coord;
layout(location=2) in vec2 repeatUV;
layout(location=3) in float correction;
out float lighting;
out vec2 tile;
uniform vec4 u,v,w;
uniform vec2 shift;
out vec2 uv;
void main(){
  vec4 p=vec4(point,1.);
  float d=dot(w,p);
  gl_Position=vec4(dot(u,p),dot(v,p),d-2.,d);
  uv=coord;
  tile=repeatUV+shift;
  lighting=correction;
}`
const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo,material;
in vec2 tile;
in float lighting;
uniform bool detailed;
uniform float gain;
uniform bool terrain;
in vec2 uv;
out vec4 color;
void main(){
  vec2 edge=min(uv,1.-uv);
  float a=terrain?clamp(min(edge.x,edge.y)*8.,0.,1.):1.;
  vec4 surface=detailed?texture(material,tile):vec4(0.5,0.5,0.5,1.);
  if(surface.a<0.45)discard;
  vec3 pigment=detailed?surface.rgb*(255./128.):vec3(1.);
  color=vec4(texture(photo,uv).rgb*gain*a*pigment*lighting,a);
}`

/** Hardware path for the real scene only. CPU and GL share the exact
 * perspective camera, metric vertices and source texture coordinates. */
export function gpu(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) throw Error('WebGL fehlt')
  const gl = context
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
  gl.uniform1i(gl.getUniformLocation(program, 'material'), 1)
  const detailed = gl.getUniformLocation(program, 'detailed')
  const shift = gl.getUniformLocation(program, 'shift')
  function upload(vertices: Float32Array, dynamic = false) {
    const buffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
    buffers.set(vertices, buffer)
  }
  function texture(image: HTMLImageElement | HTMLCanvasElement, repeat: boolean, atlas = false) {
    if (textures.has(image)) return
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, atlas ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR)
    if (!atlas) gl.generateMipmap(gl.TEXTURE_2D)
    textures.set(image, tex)
  }
  let active: Layer[] = []
  return (layers: Layer[], pose: Orbit, width: number, height: number, _moving?: boolean, side?: -1 | 1) => {
    if (active !== layers) {
      for (const [img, t] of textures)
        if (!layers.some((l) => (l.surface ?? l.image) === img || l.detail?.image === img)) {
          gl.deleteTexture(t)
          textures.delete(img)
        }
      for (const b of buffers.values()) gl.deleteBuffer(b)
      buffers.clear()
      for (const layer of layers) {
        upload(layer.vertices, layer.dynamic)
        if (layer.shading) upload(layer.shading, true)
        texture(layer.surface ?? layer.image, false, layer.atlas)
        if (layer.detail) {
          upload(layer.detail.coords)
          texture(layer.detail.image, true)
        }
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
      if (layer.side && layer.side !== side) continue
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.get(layer.vertices)!)
      if (layer.dynamic) gl.bufferSubData(gl.ARRAY_BUFFER, 0, layer.vertices)
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0)
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12)
      if (layer.shading) {
        gl.enableVertexAttribArray(3)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.get(layer.shading)!)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, layer.shading)
        gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0)
      } else {
        gl.disableVertexAttribArray(3)
        gl.vertexAttrib1f(3, 1)
      }
      gl.uniform1i(detailed, layer.detail ? 1 : 0)
      gl.uniform2fv(shift, reflection(layer, pose))
      if (layer.detail) {
        gl.enableVertexAttribArray(2)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.get(layer.detail.coords)!)
        gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0)
      } else gl.disableVertexAttribArray(2)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, textures.get(layer.detail?.image ?? layer.surface ?? layer.image)!)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1f(gain, layer.light ?? 1)
      gl.uniform1i(terrain, layer.terrain ? 1 : 0)
      gl.bindTexture(gl.TEXTURE_2D, textures.get(layer.surface ?? layer.image)!)
      gl.drawArrays(gl.TRIANGLES, 0, layer.vertices.length / 5)
    }
  }
}
