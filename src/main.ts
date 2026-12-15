import { macPlatform } from './navigation.ts'
import './style.css'
import { reality } from './reality.ts'
import { stage } from './render/stage.ts'
import { controls } from './controls.ts'
import { views } from './render/camera.ts'
import { crossing } from './crossing.ts'
import { city, schloss } from './world/plate.ts'

const modifier = macPlatform(navigator.platform) ? '⌘' : 'Strg'
document.querySelector('#orbit-key')!.textContent = modifier
const model = stage(document.querySelector<HTMLCanvasElement>('#model')!)
const control = controls(model.canvas, model.camera, model.changed)
const select = document.querySelector('select')!
const choice = document.querySelector('#choice')!
const dialog = document.querySelector<HTMLDialogElement>('#help')!
reality(model.snapshot, crossing(model.canvas, model.camera, model.changed, control.stop))
document.querySelector('#locate')!.addEventListener('click', () => control.go(schloss.title))
const full = document.querySelector<HTMLButtonElement>('#full')!

for (const name of Object.keys(views)) select.add(new Option(name, name))
const custom = new Option('Freier Blick')
custom.disabled = true
custom.hidden = true
select.add(custom)
function selected(name: string) {
  select.value = name
  choice.textContent = name
  document.title = 'Grevenbroich virtuell · ' + (name === 'Freier Blick' ? city.title : name)
  model.canvas.setAttribute(
    'aria-label',
    'Papiermodell „' +
      name +
      '“. Ziehen, Pfeiltasten oder WASD zum Bewegen. Mit ' +
      modifier +
      ' ziehen zum Drehen, Plus und Minus zum Zoomen.',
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
