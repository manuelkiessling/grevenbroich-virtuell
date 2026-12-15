import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { writeFileSync, mkdirSync } from 'node:fs'

const vite = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
await vite.listen()
const browser = await chromium.launch(
  process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' },
)
try {
  const page = await browser.newPage()
  await page.goto(vite.resolvedUrls!.local[0] + '?renderer=cpu')
  await page.waitForSelector('canvas[data-ready="still"]')
  const rows = await page.evaluate(async () => {
    const { software } = await import('/src/render/cpu.ts' as string)
    const { frame, views } = await import('/src/render/camera.ts' as string)
    const { load } = await import('/src/render/loader.ts' as string)
    const { batches } = await load()
    const canvas = document.createElement('canvas'),
      engine = software(canvas)
    const rows = []
    for (const name of ['Innenstadt', 'Marktplatz', 'Altes Schloss']) {
      const camera = views[name]()
      const times = []
      let triangles = 0
      for (let i = -5; i < 24; i++) {
        const f = frame({ ...camera, yaw: camera.yaw + i * 0.043 }, 640, 400)
        const start = performance.now()
        triangles = engine.render(batches, f, 640, 400)
        if (i >= 0) times.push(performance.now() - start)
      }
      times.sort((a, b) => a - b)
      const f = frame(camera, 640, 400)
      const render = (scene: unknown[]) => {
        engine.render(scene, f, 640, 400)
        return canvas.getContext('2d')!.getImageData(0, 0, 640, 400).data
      }
      const normal = render(batches),
        img = canvas.toDataURL()
      const full = render(
        batches.map((b: import('../src/render/format.ts').Batch) => ({
          ...b,
          blocks: b.blocks
            ?.filter((bl) => f.pixels >= 6 || !bl.small)
            .map((bl) => ({ ...bl, dx: 1e4, dy: 1e4, dz: 1e4 })),
        })),
      )
      let difference = 0
      normal.forEach((v, i) => {
        if (v !== full[i]) difference++
      })
      rows.push({ name, triangles, ms: +times[12].toFixed(2), p95: +times[22].toFixed(2), difference, img })
    }
    return rows
  })
  console.table(
    rows.map(({ name, triangles, ms, p95, difference }) => ({ name, triangles, ms, p95, difference })),
  )
  for (const row of rows) assert.equal(row.difference, 0, 'Die räumliche Auswahl lässt Teile im Bild aus')
  // Compare both cached lighting records with a fresh depth test for every
  // pixel. Reuse the same view at different times, then move and resize it.
  const differences = await page.evaluate(async () => {
    const { model } = await import('/src/real/architecture.ts' as string)
    const { morph } = await import('/src/real/morph.ts' as string)
    const { raster } = await import('/src/real/render.ts' as string)
    const plan = morph(await model('palas'), await model('castle'))
    const layers: import('../src/real/render.ts').Layer[] = plan.layers
    const canvas = document.createElement('canvas'),
      draw = raster(canvas)
    const pose = { yaw: -0.43, tilt: 0.34, zoom: 1.03, center: [-5, 6.1, 2] }
    let differences = 0
    for (const [w, yaw, t] of [
      [432, -0.43, 0.28],
      [432, -0.43, 0.51],
      [432, -0.43, 0.74],
      [432, -2.77, 0.74],
      [390, -2.77, 0.74],
      [390, -2.77, 0.32],
    ]) {
      pose.yaw = yaw
      plan.sample(t)
      for (const side of [-1, 1]) {
        const capture = () => canvas.getContext('2d')!.getImageData(0, 0, w, 316).data
        draw(layers, pose, w, 316, true, side)
        const cached = capture()
        draw([...layers.filter((l) => l.side === side), ...layers.filter((l) => !l.side)], pose, w, 316, true)
        const fresh = capture()
        for (let i = 0; i < fresh.length; i++) if (cached[i] !== fresh[i]) differences++
      }
    }
    return differences
  })
  console.log('Zeitwechsel CPU, abweichende Farbkanäle', differences)
  assert.equal(differences, 0, 'Die Wiederverwendung des Hintergrunds verändert das Bild')
  if (process.env.IMAGES) {
    mkdirSync(process.env.IMAGES, { recursive: true })
    rows.forEach((row, i) =>
      writeFileSync(process.env.IMAGES + '/' + i + '.png', Buffer.from(row.img.split(',')[1], 'base64')),
    )
  }
} finally {
  await browser.close()
  await vite.close()
}
