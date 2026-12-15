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
  assert.ok(
    await live.evaluate((canvas: HTMLCanvasElement) => canvas.width >= canvas.clientWidth),
    'Auflösung nach der Ankunft',
  )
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
  await page.waitForSelector('main:not(.crossing) #model[data-ready="still"]')
  await afterPaint(page)
  assert.equal(await live.getAttribute('data-progress'), null)
  assert.equal(await page.locator('#ticks.playing').count(), 0)
  console.log('Zeitwechsel mit Umkehr und Abbruch', await live.getAttribute('data-renderer'))
}

async function checkNavigation(page: Page) {
  const button = page.locator('#jump')
  const position = async () => {
    await afterPaint(page)
    const { x, y } = (await page.locator('#portal').boundingBox())!
    return [x, y]
  }
  const center = await position()
  const size = async () => (await button.boundingBox())!.width
  const diameter = await size()
  assert.ok(diameter < 30 && !(await button.locator('.caption').isVisible()))
  assert.ok((await page.locator('#pin').boundingBox())!.width >= 44)
  const tap = async (key: string) => {
    await page.evaluate((key) => {
      for (const type of ['keydown', 'keyup'])
        window.dispatchEvent(new KeyboardEvent(type, { key, cancelable: true }))
    }, key)
    return position()
  }
  const [x, y] = center
  const next = await tap('w')
  assert.ok(next[0] > x && next[1] > y)
  assert.ok(
    Math.abs((next[0] - 512) / (x - 512) - (next[1] - 360) / (y - 360)) < 0.001,
    'Fahrt verschiebt die Blickachse',
  )
  assert.deepEqual(await tap('ArrowDown'), center)
  assert.deepEqual(await tap('ArrowUp'), next)
  assert.deepEqual(await tap('S'), center)
  const left = await tap('ArrowLeft')
  assert.equal(left[1], y)
  assert.equal(left[0], x + 16)
  assert.deepEqual(await tap('d'), center)
  assert.deepEqual(await tap('a'), left)
  assert.deepEqual(await tap('ArrowRight'), center)
  await page.keyboard.down('d')
  await page.waitForTimeout(230)
  await page.keyboard.up('d')
  const held = await position()
  assert.ok(held[0] < x - 18)
  await waitForModel(page)
  assert.deepEqual(await position(), held)
  await page.keyboard.press('0')
  await position()
  await page.mouse.move(380, 310)
  await page.mouse.down()
  await page.mouse.move(415, 325)
  await page.mouse.up()
  assert.deepEqual(await position(), [x + 35, y + 15])
  const modifier = (await page.locator('#orbit-key').textContent()) === '⌘' ? 'Meta' : 'Control'
  await page.keyboard.down(modifier)
  await page.mouse.down()
  await page.mouse.move(415, 360)
  await page.mouse.up()
  await page.keyboard.up(modifier)
  const rotated = await position()
  assert.equal(rotated[0], x + 35)
  assert.notEqual(rotated[1], y + 50)
  await page.keyboard.press('0')
  await position()
  await page.mouse.move(x, y)
  const wheel = async (value: number) => {
    await page.mouse.wheel(0, value)
    await afterPaint(page)
    await waitForModel(page)
    return size()
  }
  for (let i = 0; i < 5; i++) await wheel(-208)
  const large = await size()
  assert.ok(large > diameter && large <= 44)
  assert.ok((await wheel(-120)) > 170)
  assert.ok(await button.locator('.caption').isVisible())
  assert.ok((await wheel(120)) <= 44)
  await page.keyboard.press('0')
  await position()
  await waitForModel(page)
  console.log('Kamerafahrt, Seitwärtsbewegung, Ziehen und Zoomschwelle geprüft')
}

async function checkSchloss(page: Page, requests: Set<string>) {
  const model = page.locator('#model')
  assert.equal(await model.getAttribute('data-scene'), 'innenstadt')
  assert.equal(requests.size, 0, 'Fotos zu früh geladen')
  await page.locator('[data-action=left]').click()
  await page.mouse.move(512, 360)
  await page.mouse.wheel(0, -126)
  await afterPaint(page)
  await waitForModel(page)
  const clip = { x: 150, y: 110, width: 700, height: 490 }
  await afterPaint(page)
  // Compare the entire city, including the area underneath the marker.
  // Check its location and focus separately from CSS shadows and antialiasing.
  const marker = page.locator('#jump')
  const position = await marker.boundingBox()
  const captureCity = (name: string) =>
    page.screenshot({
      style: 'main { background: #f6f1e7 !important } main > :not(canvas) { visibility:hidden !important }',
      path: process.env.IMAGES ? process.env.IMAGES + '/' + name + '.png' : undefined,
    })
  const before = await captureCity('before')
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
  assert.ok((await snapshot('same-view')).equals(detailed), 'Blickwinkel beim Zeitwechsel verändert')
  await live.dblclick({ position: { x: 512, y: 360 } })
  await afterPaint(page)
  await still('castle', 2025)
  assert.ok(!(await snapshot('focus')).equals(detailed), 'Doppelklick ohne Wirkung')
  await page.locator('[data-pose=above]').click()
  await afterPaint(page)
  await still('castle', 2025)
  await live.focus()
  const above = await snapshot('above')
  const flightStep = async (key: string) =>
    live.evaluate((el, key) => {
      for (const type of ['keydown', 'keyup'])
        el.dispatchEvent(new KeyboardEvent(type, { bubbles: true, key, cancelable: true }))
    }, key)
  await flightStep('w')
  await afterPaint(page)
  await still('castle', 2025)
  assert.ok(!(await snapshot('closer')).equals(above), 'Fahrt in der Draufsicht fehlt')
  await flightStep('ArrowDown')
  await afterPaint(page)
  await still('castle', 2025)
  const returned = PNG.sync.read(await snapshot('above-again')).data
  // SwiftShader can round displayed colour channels one code value either
  // way on successive frames. CPU results must match exactly.
  const rounding = (await live.getAttribute('data-renderer')) === 'CPU' ? 0 : 1
  assert.ok(
    PNG.sync.read(above).data.every((c, i) => Math.abs(c - returned[i]) <= rounding),
    'Rückfahrt verändert das Ziel',
  )
  await time.press('ArrowLeft')
  await still('palas', 1909)
  assert.equal(requests.size, 0)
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
    await page.getByRole('button', { name: year, exact: true }).click()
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
  await page.waitForSelector('main:not(.crossing) #model[data-ready=still]')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'jump')
  await afterPaint(page)
  assert.deepEqual(await marker.boundingBox(), position)
  assert.ok((await captureCity('after')).equals(before), 'Kamerabild nach der Rückkehr verändert')
  await page.keyboard.press('0')
  await afterPaint(page)
  await waitForModel(page)
  assert.equal(await page.locator('#choice').textContent(), 'Innenstadt')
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
      document.querySelector<HTMLButtonElement>('[data-action=right]')!.click()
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
      if (cpu) {
        const url = '**/api/v1/places/altes-schloss.json'
        await page.route(url, (route) => route.fulfill({ status: 503, body: '' }), { times: 1 })
        await page.locator('#pin').click()
        await page.locator('#failed').waitFor()
        await page.waitForSelector('main:not([inert]) #jump')
        let resume!: () => void
        const held = new Promise<void>((resolve) => {
          resume = resolve
        })
        await page.route(
          url,
          async (route) => {
            await held
            await route.continue()
          },
          { times: 1 },
        )
        await page.locator('#jump').click()
        await page.locator('#flight button').click()
        await page.waitForSelector('main:not([inert]) #jump')
        resume()
        await afterPaint(page)
        assert.equal(await page.locator('#journey').isVisible(), false)
      }
      if (cpu) await checkNavigation(page)
      await checkSchloss(page, photos)
      const image = PNG.sync.read(await page.screenshot())
      let red = 0
      for (let i = 0; i < image.data.length; i += 4) if (image.data[i] - image.data[i + 1] > 75) red++
      assert.ok(red > 2200, 'Dächer fehlen')
      const select = page.getByLabel('Blickwinkel auswählen')
      for (const name of ['Innenstadt', 'Marktplatz', 'Altes Schloss']) {
        await select.selectOption({ label: name })
        await afterPaint(page)
        await waitForModel(page)
        if (cpu || process.env.BENCH_GL) {
          const result = await spin(page)
          console.log(name, JSON.stringify(result))
          assert.ok(result.draws >= 80)
          assert.equal(result.idle, 0)
        }
      }
      await select.selectOption({ label: 'Bahnhof' })
      await afterPaint(page)
      await waitForModel(page)
      assert.ok(await page.locator('#locate').isVisible())
      await page.locator('#locate').click()
      await page.locator('#jump').waitFor()
      assert.equal(await page.locator('#choice').textContent(), 'Altes Schloss')
      await page.keyboard.press('0')
      await afterPaint(page)
      await page.setViewportSize({ width: 390, height: 844 })
      await waitForModel(page)
      await page.locator('#info').click()
      assert.ok(await page.locator('#help').isVisible())
      await page.locator('#help .credits').click()
      assert.match((await page.locator('#records').textContent())!, /Flächennutzung/)
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.locator('#jump').click()
      await page.waitForSelector('main.crossing')
      await page.waitForSelector('#live[data-state=still]')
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
