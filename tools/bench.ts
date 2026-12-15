import { strict as assert } from 'node:assert'
import { chromium, type Page } from 'playwright-core'
import { preview } from 'vite'
import { PNG } from 'pngjs'

async function waitForModel(page: Page) {
  await page.waitForSelector('canvas[data-ready="still"]', { timeout: 12000 })
}
async function spin(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.querySelector('canvas')!
    const samples: number[] = [],
      pixels: number[] = []
    let renders = 0
    const watch = new MutationObserver((list) => (renders += list.length))
    watch.observe(canvas, { attributeFilter: ['data-ready'] })
    const tick = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
    let previous = await tick()
    for (let i = 0; i < 80; i++) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
      const time = await tick()
      if (i >= 16) {
        samples.push(time - previous)
        pixels.push(canvas.width * canvas.height)
      }
      previous = time
    }
    await new Promise((resolve) => setTimeout(resolve, 450))
    const after = renders
    await new Promise((resolve) => setTimeout(resolve, 250))
    watch.disconnect()
    const avg = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
    const p95 = samples.sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]
    return {
      backend: canvas.dataset.renderer,
      draws: after,
      idle: renders - after,
      fps: +(1000 / avg(samples)).toFixed(1),
      p95_ms: +p95.toFixed(1),
      pixels: Math.round(avg(pixels)),
    }
  })
}

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false }, logLevel: 'error' })
const base = server.resolvedUrls!.local[0]
try {
  for (const cpu of [true, false]) {
    const browser = await chromium.launch({
      ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }),
      args: cpu ? ['--disable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    try {
      const page = await browser.newPage({ viewport: { width: 1024, height: 720 }, reducedMotion: 'reduce' })
      const errors: string[] = []
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('request', (req) => {
        if (!req.url().startsWith(base) && !req.url().startsWith('data:')) errors.push(req.url())
      })
      page.setDefaultTimeout(7500)
      if (!cpu) {
        await page.goto(base)
        await waitForModel(page)
        console.log('Automatik auf SwiftShader:', await page.locator('canvas').getAttribute('data-renderer'))
      }
      await page.goto(cpu ? base : base + '?renderer=gl')
      await waitForModel(page)
      const model = page.locator('canvas')
      assert.equal(await model.getAttribute('data-renderer'), cpu ? 'CPU' : 'WebGL 2')
      const image = PNG.sync.read(await page.screenshot())
      let red = 0
      for (let i = 0; i < image.data.length; i += 4) if (image.data[i] - image.data[i + 1] > 75) red++
      assert.ok(red > 2200, 'Dächer fehlen')
      for (const [view, label] of [
        ['Papierstadt', 'Start'],
        ['Alle 1.000 Platten', 'Übersicht'],
        ['An der Erft', 'Einzelplatte'],
      ]) {
        if (label !== 'Start') {
          await page.getByLabel('Blickwinkel auswählen').selectOption({ label: view })
          await page.waitForSelector(
            label === 'Übersicht'
              ? 'canvas[data-detail="0"][data-tiles="1000"][data-ready="still"]'
              : 'canvas[data-detail="2"][data-tiles="1"][data-ready="still"]',
          )
        }
        if (!cpu && !process.env.BENCH_GL) {
          console.log('SwiftShader', label, await model.getAttribute('data-tiles'), 'Platten')
          continue
        }
        const result = await spin(page)
        console.log(browser.version(), label, JSON.stringify(result))
        assert.ok(result.draws >= 80)
        assert.equal(result.idle, 0)
      }
      await page.mouse.move(512, 360)
      await page.mouse.down()
      await page.mouse.move(720, 280, { steps: 4 })
      await page.mouse.up()
      await page.mouse.wheel(0, 480)
      await page.mouse.wheel(0, 180)
      await page.waitForSelector('canvas[data-detail="1"][data-ready="still"]')
      await page.getByLabel('Blickwinkel auswählen').selectOption({ label: 'Das Papierboot' })
      await page.waitForSelector('canvas[data-detail="2"][data-ready="still"]')
      await page.keyboard.press('0')
      await page.waitForSelector('canvas[data-detail="1"][data-ready="still"]')
      assert.equal(await page.locator('#choice').textContent(), 'Papierstadt')
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForSelector('canvas[data-detail="0"][data-ready="still"]')
      await page.keyboard.press('w')
      await page.waitForSelector('canvas[data-tiles="1000"][data-ready="still"]')
      if (process.env.IMAGES)
        await page.screenshot({ path: process.env.IMAGES + (cpu ? '/cpu.png' : '/gl.png') })
      await page.mouse.dblclick(190, 415)
      await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.tiles) < 80)
      await page.locator('#info').click()
      assert.equal(await page.locator('dialog').isVisible(), true)
      await page.keyboard.press('Escape')
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
