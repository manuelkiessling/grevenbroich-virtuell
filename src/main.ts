import './style.css'
import { reality } from './reality.ts'
import { stage } from './render/stage.ts'
import { controls } from './controls.ts'
import { views } from './render/camera.ts'
import { schloss, study } from './world/plate.ts'

const model = stage(document.querySelector<HTMLCanvasElement>('#model')!)
const control = controls(model.canvas, model.camera, model.changed)
const select = document.querySelector('select')!
const choice = document.querySelector('#choice')!
const dialog = document.querySelector<HTMLDialogElement>('#help')!
const jump = reality(model.snapshot, () => select.value)
const returnPlace = document.querySelector<HTMLButtonElement>('#return-place')!
returnPlace.addEventListener('click', () => control.go(schloss.title))
const full = document.querySelector<HTMLButtonElement>('#full')!

for (const name of Object.keys(views)) select.add(new Option(name, name))
function selected(name: string) {
  select.value = name
  const real = !!model.camera.place
  jump.hidden = !real
  returnPlace.hidden = real
  dialog.querySelector<HTMLButtonElement>('.credits')!.hidden = !real
  choice.textContent = name
  const title = real ? schloss.title : study.title
  document.title = 'Grevenbroich virtuell · ' + title
  document
    .querySelectorAll('#spot .eyebrow, #help .eyebrow')
    .forEach((tag) => (tag.textContent = real ? 'Stadtmitte · Schlossplatz' : 'Testwelt · 1.000 Platten'))
  document.querySelector('#about')!.textContent = title
  document.querySelector('#origin')!.textContent = real
    ? 'Grundrisse und Dachhöhen nach dem 3D-Gebäudemodell von Geobasis NRW. Fassaden, Bäume und Wege sind aus Fotos und Luftbildern vereinfacht.'
    : study.origin.kind === 'study'
      ? '1.000 Varianten der Studie „An der Erft“ bilden eine Testwelt. ' + study.origin.note
      : ''
  model.canvas.setAttribute(
    'aria-label',
    'Papiermodell „' + name + '“. Pfeiltasten zum Drehen, Plus und Minus zum Zoomen.',
  )
}
select.addEventListener('change', () => {
  control.go(select.value)
  select.blur()
})
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => {
  button.addEventListener('click', () => control.action(button.dataset.action!))
})
model.canvas.addEventListener('view', (e) => selected((e as CustomEvent<string>).detail))
selected(model.startView)
document.querySelector('#info')!.addEventListener('click', () => dialog.showModal())
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return
  const r = dialog.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
})
full.hidden = !document.fullscreenEnabled
full.addEventListener('click', async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
})
document.addEventListener('fullscreenchange', () => {
  full.title = document.fullscreenElement ? 'Vollbild beenden' : 'Vollbild'
  full.setAttribute('aria-label', full.title)
  full
    .querySelector('path')!
    .setAttribute(
      'd',
      document.fullscreenElement
        ? 'M3 9h5V4m8 0v5h5M3 15h5v5m8 0v-5h5'
        : 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
    )
})
