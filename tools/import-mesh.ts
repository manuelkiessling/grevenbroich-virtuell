/** Optional, offline preprocessing. Only repeat on a deliberate source update.
 * The five leaf nodes are from NRW I3S layer 0 (3d15b704-a883-4449-b4bd-05e5a4cce582).
 * Positions in buffer 0 are offsets to each node's OBB centre, in metres.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { schloss } from '../src/world/plate.ts'
import { rings, local } from '../src/world/rings.ts'
const footprints = Object.values(rings).map((r) => r.map(local))
// Discard spurious vertical curtains produced by matching the canopies
// from above. Keep the original survey on and around all castle buildings.
function building(x: number, z: number) {
  return footprints.some((points) => {
    let inside = false
    for (const [i, [a, b]] of points.entries()) {
      const [c, d] = points[(i + 1) % points.length]
      const dx = c - a,
        dz = d - b
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)))
      if ((x - a - dx * t) ** 2 + (z - b - dz * t) ** 2 < 2.8 ** 2) return true
      if (z > b !== z > d && x < a + ((z - b) * dx) / dz) inside = !inside
    }
    return inside
  })
}
const base = 'https://www.gis.nrw.de/geobasis/3D_mesh/SceneServer/layers/0/'
const out = 'public/schloss/mesh/'
mkdirSync(out, { recursive: true })
async function source(path: string) {
  if (process.argv[2]) return readFileSync(process.argv[2] + '/' + path.replaceAll('/', '_'))
  const response = await fetch(base + path)
  if (!response.ok) throw Error(path + ' ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}
for (const id of [17456902, 17456677, 17456709, 17456722, 17456876]) {
  const index = id + 1
  const page = JSON.parse((await source('nodepages/' + Math.floor(index / 64))).toString())
  const n = page.nodes.find((v: { index: number }) => v.index === index)
  if (n.mesh.geometry.resource !== id || n.mesh.material.resource !== id)
    throw Error('I3S-Index hat sich geändert')
  const [e, north, h] = n.obb.center
  if (Math.hypot(e - schloss.anchor[0], north - schloss.anchor[1]) > 75)
    throw Error('Kachel außerhalb des Schlossplatzes')
  const data = await source('nodes/' + id + '/geometries/0')
  const count = data.readUInt32LE(0)
  if (count !== n.mesh.geometry.vertexCount || count % 3) throw Error('Unbekanntes Format')
  const vertices: number[] = []
  for (let i = 0; i < count; i += 3) {
    const tri = [i, i + 1, i + 2].map((j) => [
      data.readFloatLE(8 + j * 12) + e - schloss.anchor[0],
      data.readFloatLE(16 + j * 12) + h - 51,
      schloss.anchor[1] - north - data.readFloatLE(12 + j * 12),
      data.readFloatLE(8 + 12 * count + j * 8),
      data.readFloatLE(12 + 12 * count + j * 8),
    ])
    if (!tri.some(([x, , z]) => building(x, z))) continue
    for (const v of tri)
      for (const [k, q] of v.entries()) {
        const t = Math.round(q * (k < 3 ? 500 : 30000))
        if (!Number.isFinite(t) || Math.abs(t) > 32767) throw Error('Wertebereich überschritten')
        vertices.push(t)
      }
  }
  writeFileSync(out + id + '.bin', new Int16Array(vertices))
  writeFileSync(out + id + '.jpg', await source('nodes/' + id + '/textures/0'))
  console.log(id, vertices.length / 15, 'Dreiecke')
}
