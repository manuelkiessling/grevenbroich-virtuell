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
    // Use real model data with a fixed pixel budget, independent of the adaptive display.
    const { software } = await import('/src/render/cpu.ts' as string)
    const { frame, views } = await import('/src/render/camera.ts' as string)
    const { visible } = await import('/src/world/grid.ts' as string)
    const { load } = await import('/src/render/loader.ts' as string)
    const results = []
    for (const [name, level] of [
      ['An der Erft', 2],
      ['Papierstadt', 1],
      ['Alle 1.000 Platten', 0],
    ] as const) {
      const canvas = document.createElement('canvas'),
        engine = software(canvas)
      const batch = await load('erft-01', level)
      for (const mode of ['Drehen', 'Schieben']) {
        const times = []
        const camera = views[name]()
        let n = 0,
          last
        for (let i = -5; i < 24; i++) {
          const start = performance.now()
          const pose = { ...camera, origin: [...camera.origin] }
          if (mode === 'Drehen') pose.yaw += i * 0.043
          else pose.origin[0] += i * 0.12
          const f = frame(pose, 640, 400)
          f.moving = true
          f.tiles = visible(f, 640, 400, name === 'An der Erft')
          n += i >= 0 ? f.tiles.length : 0
          engine.render(batch, f, 640, 400)
          last = f
          if (i >= 0) times.push(performance.now() - start)
        }
        times.sort((a, b) => a - b)
        // A separate stationary pass is the reference for the subpixel cache.
        // Reversing the submission order must not alter any receiving shadow.
        const capture = () => canvas.getContext('2d')!.getImageData(0, 0, 640, 400).data
        const moving = capture()
        engine.render(batch, { ...last, moving: false }, 640, 400)
        const stationary = capture(),
          img = canvas.toDataURL()
        engine.render(batch, { ...last, moving: false, tiles: [...last.tiles].reverse() }, 640, 400)
        const reversed = capture()
        let shadowErrors = 0,
          delta = 0
        for (let i = 0; i < stationary.length; i += 4) {
          if (stationary[i + 3] !== reversed[i + 3]) shadowErrors++
          for (let k = 0; k < 3; k++) {
            delta +=
              Math.abs(
                (stationary[i + k] - 240) * stationary[i + 3] - (moving[i + k] - 240) * moving[i + 3],
              ) / 255
          }
        }
        results.push({
          name,
          mode,
          plates: Math.round(n / 24),
          ms: +((times[11] + times[12]) / 2).toFixed(2),
          p95: +times[22].toFixed(2),
          img,
          shadowErrors,
          delta: +(delta / (640 * 400 * 3)).toFixed(3),
        })
      }
    }
    return results
  })
  console.table(
    rows.map(({ name, mode, plates, ms, p95, delta, shadowErrors }) => ({
      name,
      mode,
      plates,
      ms,
      p95,
      delta,
      shadowErrors,
    })),
  )
  for (const row of rows) {
    assert.equal(row.shadowErrors, 0, 'Schatten hängen von der Zeichenreihenfolge ab')
    assert.ok(row.delta < 4, 'Abweichung zur ruhenden Ansicht zu groß')
  }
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
