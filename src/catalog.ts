import { references, type PlaceDetails, type Source } from './domain/catalog.ts'
import { schloss } from './world/plate.ts'

let cached: Promise<PlaceDetails> | undefined
export function getCastle() {
  if (!cached)
    cached = fetch('./api/v1/places/' + schloss.id + '.json')
      .then(async (response) => {
        if (!response.ok) throw Error('Kein Katalog')
        const data: PlaceDetails = await response.json()
        if (data.id !== schloss.id || !data.moments.length) throw Error('Unbekannter Ort')
        return data
      })
      .catch((e) => {
        cached = undefined
        throw e
      })
  return cached
}
function link(text: string, url: string) {
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  a.textContent = text
  return a
}
export async function credits(year?: number, selection?: string[], modelId?: string) {
  const dialog = document.querySelector<HTMLDialogElement>('#sources')!
  const body = dialog.querySelector<HTMLElement>('#records')!
  const paragraph = (text: string, tag = 'p') => {
    const p = document.createElement(tag)
    p.textContent = text
    body.append(p)
    return p
  }
  body.replaceChildren()
  dialog.showModal()
  dialog.scrollTop = 0
  try {
    const place = await getCastle()
    const moment = place.moments.find((m) => m.year === year)
    const model = place.models.find((m) => m.id === modelId)
    const keys = model?.references ?? (moment ? references(moment) : selection)
    if (model) {
      paragraph('Detailmodell · ' + model.title, 'h3')
      paragraph(model.note)
      paragraph(
        'Die Bilder dienen als Vorlagen. Geometrie, Materialien und Licht wurden für die 3D-Ansicht neu erstellt.',
      )
    } else if (moment) {
      paragraph(year + ' · ' + (moment.kind === 'survey' ? '3D-Aufnahme' : 'Rekonstruktion'), 'h3')
      paragraph(moment.note)
    } else if (selection) {
      paragraph(
        selection.includes('archive')
          ? 'Die Ausschnitte sind am Giebel ausgerichtet. Wegen der unterschiedlichen Kamerastandorte weichen die Perspektiven leicht ab.'
          : 'Die Luftbilder zeigen denselben Ausschnitt von 150 × 120 Metern. Norden ist oben. Bei historischen Aufnahmen sind leichte Lageabweichungen möglich.',
      )
    } else {
      paragraph('Papierstadt · Innenstadt', 'h3')
      paragraph(
        'Die Innenstadt zeigt einen Ausschnitt von 1.240 × 1.120 Metern. Gebäude und Dachformen stammen aus dem 3D-Gebäudemodell, Straßen, Erft, Grünflächen, Gleise und Brücken aus dem Liegenschaftskataster. Gelände, Fassaden und Bäume sind vereinfacht.',
      )
      const p = paragraph('Geobasis NRW · ')
      p.append(
        link('LoD2', 'https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/'),
        ' · ',
        link(
          'Flächennutzung',
          'https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_vereinfacht?SERVICE=WFS&REQUEST=GetCapabilities',
        ),
        ' · ',
        link(
          'Bahn und Brücken',
          'https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_aaa-modell-basiert?SERVICE=WFS&REQUEST=GetCapabilities',
        ),
        ' · ',
        link('DL-DE Zero 2.0', 'https://www.govdata.de/dl-de/zero-2-0'),
      )
      paragraph('Altes Schloss · Modelle und Fotos', 'h3')
    }
    function entry(s: Source) {
      const p = paragraph('')
      p.append(
        link(s.date + ' · ' + s.title, s.url),
        document.createElement('br'),
        s.credit + ' · ',
        s.terms ? link(s.license, s.terms) : s.license,
      )
    }
    for (const s of place.sources) if (!keys || keys.includes(s.id)) entry(s)
    if (!model)
      paragraph(
        'Bodenfotos über Wikimedia Commons, als WebP gespeichert. In der Fotoansicht sind Bildausschnitte auf Fassaden projiziert und in der Helligkeit angepasst. Bearbeitete Fotoanteile behalten die genannte Lizenz.',
      )
  } catch {
    paragraph('Quellen konnten nicht geladen werden. Bitte erneut öffnen.')
  }
}
