import { strict as assert } from 'node:assert'
import { chromium, type Page } from 'playwright-core'
import { preview } from 'vite'
import { PNG } from 'pngjs'

async function waitForModel(page: Page) {
  await page.waitForSelector('canvas[data-ready="still"]', { timeout: 12000 })
}
// On a slow software GL the entire interaction can finish between two
// Playwright polls. Wait for the camera update and its queued frame.
async function afterPaint(page: Page) {
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
}
async function checkTransition(page: Page) {
  const live = page.locator('#live')
  const still = (year: number) =>
    page.waitForSelector('#live[data-state="still"][data-year="' + year + '"]', { timeout: 15000 })
  const loaded = () =>
    page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.includes('/assets/transition-')),
    )
  await still(2025)
  assert.equal(await loaded(), false, 'Die Animation wurde bereits bei reduzierter Bewegung geladen')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('#earlier').click()
  await page.waitForSelector('#live[data-state=morphing]')
  assert.equal(await loaded(), true)
  // Reverse from inside a frame, even when software GL renders slowly.
  const at = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const canvas = document.querySelector<HTMLCanvasElement>('#live')!
        function flip() {
          if (canvas.dataset.state !== 'morphing') return reject(Error('Kein Übergang'))
          const p = Number(canvas.dataset.progress)
          if (p < 0.24) return requestAnimationFrame(flip)
          document.querySelector<HTMLButtonElement>('#later')!.click()
          requestAnimationFrame(() => resolve(Number(canvas.dataset.progress)))
        }
        flip()
      }),
  )
  assert.ok(at >= 0.24 && at < 1)
  await still(2025)
  assert.equal(await live.getAttribute('data-progress'), null)
  assert.equal(await page.locator('#records-blend').isVisible(), false)
  await page.locator('#earlier').click()
  await still(1909)
  assert.equal(await live.getAttribute('data-view'), 'palas')
  await page.locator('#later').click()
  await page.waitForSelector('#live[data-state=morphing]')
  await page.keyboard.press('Escape')
  await afterPaint(page)
  assert.equal(await live.getAttribute('data-progress'), null)
  assert.equal(await page.locator('#ticks.playing').count(), 0)
  console.log('Zeitwechsel mit Umkehr und Abbruch', await live.getAttribute('data-renderer'))
}

async function checkSchloss(page: Page, requests: Set<string>) {
  const model = page.locator('#model')
  assert.equal(await model.getAttribute('data-scene'), 'altes-schloss')
  assert.equal(await model.getAttribute('data-tiles'), '1')
  assert.equal(requests.size, 0, 'Fotos zu früh geladen')
  await page.getByLabel('Blickwinkel auswählen').selectOption({ label: 'Südwestgiebel' })
  await afterPaint(page)
  await waitForModel(page)
  const clip = { x: 150, y: 110, width: 700, height: 490 }
  await afterPaint(page)
  // Chrome can re-dither the radial CSS gradient by one channel step
  // when a dialog closes. Use the same solid backdrop for both strict checks.
  const backdrop = 'main { background: #f6f1e7 !important }'
  const before = await page.screenshot({
    style: backdrop,
    clip,
    path: process.env.IMAGES ? process.env.IMAGES + '/before.png' : undefined,
  })
  await page.locator('#jump').click()
  await page.waitForSelector('#live[data-year="2025"][data-state="still"]')
  const live = page.locator('#live')
  assert.equal(await live.getAttribute('data-renderer'), await model.getAttribute('data-renderer'))
  const onlyPhotos = () => [...requests].filter((p) => /giebel-/.test(p))
  assert.equal(onlyPhotos().length, 0)
  const time = page.locator('#time')
  assert.equal(await live.getAttribute('data-view'), 'castle')
  assert.equal(await time.getAttribute('max'), '1')
  assert.equal(requests.size, 0, 'Das Detailmodell lädt Fotoquellen')
  const still = async (view: string, year: number) =>
    page.waitForSelector('#live[data-view="' + view + '"][data-year="' + year + '"][data-state="still"]')
  const snapshot = async (name: string) =>
    page.screenshot({
      clip: { ...clip, height: 400 },
      path: process.env.IMAGES ? process.env.IMAGES + '/' + name + '.png' : undefined,
    })
  const detailed = await snapshot('ensemble')
  await time.press('Home')
  await still('palas', 1909)
  const historic = await snapshot('palas')
  assert.ok(!historic.equals(detailed), 'Bauzustände erscheinen identisch')
  await page.locator('#evidence').click()
  assert.match((await page.locator('#records').textContent())!, /Quedenfeldt/)
  await page.keyboard.press('Escape')
  await time.press('End')
  await still('castle', 2025)
  assert.equal(requests.size, 0, 'Das historische Modell lädt Fotos')
  await page.locator('#photo-view').click()
  await still('photo', 2025)
  assert.equal(await page.locator('#quality').textContent(), '3D-Aufnahme')
  const surveyImage = await snapshot('survey')
  assert.ok(!surveyImage.equals(detailed))
  await page.locator('#detail-view').click()
  await still('castle', 2025)
  assert.ok((await snapshot('same-view')).equals(detailed), 'Blickwinkel beim Vergleich verändert')
  await page.locator('#photo-view').click()
  await still('photo', 2025)
  await live.dblclick({ position: { x: 512, y: 360 } })
  await afterPaint(page)
  await still('photo', 2025)
  assert.ok(!(await snapshot('focus')).equals(surveyImage), 'Doppelklick ohne Wirkung')
  await page.locator('[data-pose=south]').click()
  await afterPaint(page)
  await still('photo', 2025)
  const years = await page.evaluate(
    async () => (await (await fetch('./api/v1/places.json')).json())[0].years as number[],
  )
  if ((await model.getAttribute('data-renderer')) === 'CPU') {
    for (const [index, year] of years.entries()) {
      await time.evaluate((el: HTMLInputElement, value) => {
        el.value = String(value)
        el.dispatchEvent(new Event('input'))
      }, index)
      await page.waitForSelector('#live[data-year="' + year + '"][data-state="still"]')
      assert.equal(await page.locator('#date').textContent(), String(year))
    }
    await time.press('ArrowLeft')
    const year = years[years.length - 2]
    await still('photo', year)
    await page.locator('#detail-view').click()
    await still('castle', year)
    await page.locator('#photo-view').click()
    await still('photo', year)
    console.log('Zeitreise', years.length, 'Zeitstände und beide Detailmodelle geladen')
  }
  await time.press('Home')
  await page.waitForSelector('#live[data-year="1909"][data-state="still"]')
  await page.locator('#evidence').click()
  assert.match((await page.locator('#records').textContent())!, /Quedenfeldt/)
  await page.keyboard.press('Escape')
  await live.press('ArrowLeft')
  await page.locator('[data-pose=court]').click()
  await time.press('End')
  await time.press('Home')
  await time.press('End')
  await page.waitForSelector('#live[data-year="2025"][data-state="still"]')
  await page.locator('#compare-photos').click()
  const photos = page.locator('.photos')
  await photos.waitFor()
  assert.equal(onlyPhotos().length, 2)
  const slider = photos.getByRole('slider')
  await slider.press('ArrowRight')
  assert.equal(await slider.inputValue(), '51')
  const box = (await slider.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 5 })
  await page.mouse.up()
  assert.ok(Number(await slider.inputValue()) < 30)
  await page.locator('#air').click()
  await photos.waitFor()
  for (const year of ['1954', '1984', '1998', '2025']) {
    await page.getByRole('button', { name: year }).click()
    await photos.waitFor()
    const old = year !== '2025'
    assert.equal(await slider.inputValue(), old ? '100' : '0')
    assert.match((await photos.locator(old ? '#early' : '#recent').getAttribute('src'))!, new RegExp(year))
  }
  assert.equal(onlyPhotos().length, 2)
  await page.locator('#compare').click()
  await photos.waitFor()
  assert.equal(await slider.inputValue(), '50')
  await page.locator('#overlay').click()
  assert.ok(await page.locator('#paper').isVisible())
  assert.equal(await page.locator('.past').textContent(), 'Papier')
  await page.locator('#reality .credits').click()
  await page.locator('#sources').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#back').click()
  assert.ok(await live.isVisible())
  await page.locator('#exit').click()
  await afterPaint(page)
  assert.ok(
    (
      await page.screenshot({
        style: backdrop,
        clip,
        path: process.env.IMAGES ? process.env.IMAGES + '/after.png' : undefined,
      })
    ).equals(before),
    'Kamerabild nach der Rückkehr verändert',
  )
  await page.keyboard.press('0')
  await afterPaint(page)
  await waitForModel(page)
  assert.equal(await page.locator('#choice').textContent(), 'Altes Schloss')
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
      const photos = new Set<string>()
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('request', (req) => {
        if (req.url().startsWith(base + 'schloss/')) photos.add(req.url())
        if (!req.url().startsWith(base) && !req.url().startsWith('data:')) errors.push(req.url())
      })
      page.setDefaultTimeout(7500)
      if (!cpu) {
        await page.goto(base)
        await waitForModel(page)
        console.log('Automatik auf SwiftShader:', await page.locator('#model').getAttribute('data-renderer'))
      }
      await page.goto(cpu ? base : base + '?renderer=gl')
      await waitForModel(page)
      const model = page.locator('#model')
      assert.equal(await model.getAttribute('data-renderer'), cpu ? 'CPU' : 'WebGL 2')
      await checkSchloss(page, photos)
      if (cpu) console.log('Altes Schloss', JSON.stringify(await spin(page)))
      await page.getByLabel('Blickwinkel auswählen').selectOption({ label: 'Papierstadt' })
      await page.waitForSelector('canvas[data-scene="erft-01"][data-ready="still"]')
      assert.equal(await page.locator('#jump').isVisible(), false)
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
      assert.equal(await page.locator('#help').isVisible(), true)
      await page.keyboard.press('Escape')
      await page.getByLabel('Blickwinkel auswählen').selectOption({ label: 'Altes Schloss' })
      await page.waitForSelector('canvas[data-scene="altes-schloss"][data-ready="still"]')
      await page.locator('#jump').click()
      await checkTransition(page)
      assert.equal(await page.locator('#journey').isVisible(), false)
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
