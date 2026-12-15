import { schlossPlan } from './render/camera.ts'
import type { Frame } from './render/format.ts'
import { getCastle, credits } from './catalog.ts'
import type { PlaceDetails } from './domain/catalog.ts'
import { schlossMap } from './world/plate.ts'
import './reality.css'

export function reality(
  snapshot: (target: HTMLCanvasElement, view: Frame) => boolean,
  viewName: () => string,
) {
  let place: PlaceDetails
  document.querySelector('#help .credits')!.addEventListener('click', () => credits())
  const dialog = document.querySelector<HTMLDialogElement>('#reality')!
  const photos = dialog.querySelector<HTMLElement>('.photos')!
  const status = dialog.querySelector<HTMLElement>('#photo-status')!
  const early = dialog.querySelector<HTMLImageElement>('#early')!
  const recent = dialog.querySelector<HTMLImageElement>('#recent')!
  const input = dialog.querySelector('input')!
  const ground = dialog.querySelector<HTMLButtonElement>('#ground')!
  const air = dialog.querySelector<HTMLButtonElement>('#air')!
  const compare = dialog.querySelector<HTMLButtonElement>('#compare')!
  const paper = dialog.querySelector<HTMLCanvasElement>('#paper')!
  const overlay = dialog.querySelector<HTMLButtonElement>('#overlay')!
  let rendered = false
  const years = dialog.querySelector<HTMLElement>('#years')!
  const past = dialog.querySelector<HTMLElement>('.past')!
  const present = dialog.querySelector<HTMLElement>('.present')!
  let aerial = false,
    old = 1909,
    latest = 2008,
    version = 0

  function choices() {
    return (aerial ? place.comparisons.air : place.comparisons.ground).map((id) =>
      place.sources.find((s) => s.id === id)!,
    )
  }
  dialog.querySelector('.credits')!.addEventListener('click', () =>
    credits(
      undefined,
      choices().map((s) => s.id),
    ),
  )
  function split(value: number) {
    input.value = String(value)
    photos.style.setProperty('--split', value + '%')
    past.hidden = value < 18
    present.hidden = value > 82
    const left = paper.hidden ? String(old) : 'Papiermodell'
    const year = value === 0 ? String(latest) : value === 100 ? left : undefined
    compare.setAttribute('aria-pressed', String(paper.hidden && !year))
    input.setAttribute(
      'aria-valuetext',
      year ?? left + ' links ' + value + ' %, ' + latest + ' rechts ' + (100 - value) + ' %',
    )
    for (const button of years.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.textContent === String(year)))
  }
  // Request only the pair being viewed. Never show an old bitmap under a new date.
  async function show(value: number) {
    const current = ++version
    const subject = aerial ? 'Schlossplatz von oben' : 'Südwestgiebel des Alten Schlosses'
    const file = (year: number) => './' + choices().find((s) => s.date.startsWith(String(year)))!.file
    dialog.querySelector('#story')!.textContent = aerial
      ? '1954 fehlen die beiden Westflügel noch. Schau links vom langen Dach, wie sich der Hof schließt.'
      : 'Die Bogenreihe unter dem Dach verbindet beide Bilder. 99 Jahre liegen zwischen den Aufnahmen.'
    overlay.setAttribute('aria-pressed', 'false')
    paper.hidden = true
    early.hidden = false
    photos.hidden = true
    status.hidden = false
    status.textContent = 'Aufnahmen werden geladen …'
    for (const [image, year] of [
      [early, old],
      [recent, latest],
    ] as const) {
      image.alt = subject + ' im Jahr ' + year
      if (image.getAttribute('src') !== file(year)) image.src = file(year)
    }
    try {
      await Promise.all([early.decode(), recent.decode()])
      if (version !== current) return
      past.textContent = String(old)
      present.textContent = String(latest)
      split(value)
      photos.hidden = false
      status.hidden = true
    } catch {
      if (version === current) status.textContent = 'Bild nicht verfügbar. Wähle die Ansicht erneut.'
    }
  }
  function mode(fromAbove: boolean) {
    aerial = fromAbove
    overlay.hidden = !aerial
    dialog.classList.toggle('aerial', aerial)
    ground.setAttribute('aria-pressed', String(!aerial))
    air.setAttribute('aria-pressed', String(aerial))
    const times = choices().map((s) => Number(s.date.slice(0, 4)))
    old = times[0]
    latest = times[times.length - 1]

    years.replaceChildren()
    for (const year of times) {
      const button = document.createElement('button')
      button.textContent = String(year)
      button.addEventListener('click', () => {
        if (year !== latest) old = year
        show(year === latest ? 0 : 100)
      })
      years.append(button)
    }
    show(50)
  }
  input.addEventListener('input', () => split(input.valueAsNumber))
  ground.addEventListener('click', () => mode(false))
  air.addEventListener('click', () => mode(true))
  compare.addEventListener('click', () => show(50))
  overlay.addEventListener('click', () => {
    if (!rendered) {
      paper.width = schlossMap.width
      paper.height = schlossMap.height
      rendered = snapshot(paper, schlossPlan())
    }
    if (!rendered || photos.hidden) return
    if (!paper.hidden) {
      show(50)
      return
    }
    paper.hidden = false
    early.hidden = true
    dialog.querySelector('#story')!.textContent =
      'Ziehe die Trennlinie über den Schlossplatz. Papiermodell und Luftbild von 2025 haben denselben Maßstab.'
    past.textContent = 'Papier'
    overlay.setAttribute('aria-pressed', 'true')
    split(50)
  })
  const jump = document.querySelector<HTMLButtonElement>('#jump')!
  let launch: ((view: string) => void) | undefined
  jump.addEventListener('click', async () => {
    jump.disabled = true
    try {
      place = await getCastle()
      if (!launch) launch = (await import('./real/journey.ts')).travel(place)
      const chosen = viewName()
      launch(chosen === 'Schlosshof' ? 'court' : chosen === 'Südwestgiebel' ? 'south' : 'home')
    } catch {
      const info = document.querySelector<HTMLElement>('#status')!
      info.hidden = false
      info.textContent = 'Zeitreise nicht verfügbar. Bitte erneut versuchen.'
    } finally {
      jump.disabled = false
    }
  })
  document
    .querySelector('#evidence')!
    .addEventListener('click', () =>
      credits(
        Number(document.querySelector('#date')!.textContent),
        undefined,
        document.querySelector<HTMLElement>('#journey')!.dataset.model,
      ),
    )
  document.querySelector('#compare-photos')!.addEventListener('click', () => {
    dialog.showModal()
    mode(false)
  })
  return jump
}
