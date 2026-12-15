import './style.css'
import { stage } from './render/stage.ts'
import { controls } from './controls.ts'
import { views } from './render/camera.ts'
import { study } from './world/plate.ts'

const model = stage(document.querySelector('canvas')!)
const control = controls(model.canvas, model.camera, model.changed)
const select = document.querySelector('select')!
const choice = document.querySelector('#choice')!
const dialog = document.querySelector('dialog')!
const full = document.querySelector<HTMLButtonElement>('#full')!

for (const name of Object.keys(views)) select.add(new Option(name, name))
function selected(name: string) {
  select.value = name
  choice.textContent = name
}
select.addEventListener('change', () => {
  control.go(select.value)
  select.blur()
})
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => {
  button.addEventListener('click', () => control.action(button.dataset.action!))
})
model.canvas.addEventListener('view', (e) => selected((e as CustomEvent<string>).detail))
if (study.origin.kind === 'study')
  document.querySelector('#origin')!.textContent =
    '1.000 Varianten der Studie „An der Erft“ bilden eine Testwelt. ' + study.origin.note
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
