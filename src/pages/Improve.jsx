import { useEffect, useState } from 'react'
import * as db from '../data'
import { decode, toWav, clarity, removeSilence, level, studio } from '../audio/dsp'
import { cleanAI } from '../audio/pro'
import { peek, sendTo } from '../handoff'
import { toMp3 } from '../voice'
import Player from '../Player'
import { Btn, Card, IconBtn, Note, Page } from '../ui'

const OPTIONS = [
  ['noise', 'Limpiar ruido con IA', 'Quita ventilador, calle y zumbidos'],
  ['clear', 'Aclarar la voz', 'Se entiende cada palabra'],
  ['silence', 'Quitar silencios', 'Recorta las pausas largas'],
  ['level', 'Nivelar volumen', 'Mismo volumen en todo el audio'],
  ['studio', 'Efecto de estudio', 'Sonido más profundo'],
]

export default function Improve({ userId }) {
  const [audio] = useState(() => peek('mejorar'))
  const [original, setOriginal] = useState(null)
  const [result, setResult] = useState(null)
  const [on, setOn] = useState({ noise: true, clear: true, silence: false, level: true, studio: false })
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const fail = text => setNote({ error: true, text })

  useEffect(() => {
    if (!audio) { location.hash = 'proyectos'; return }
    db.audioBlob(audio.path).then(setOriginal).catch(() => fail('No se pudo abrir el audio.'))
  }, [])

  async function improve() {
    setBusy(true); setResult(null); setNote({ text: 'Preparando…' })
    try {
      let x = await decode(original)
      if (x.length > 44100 * 600) throw new Error('largo')
      let warn = ''
      if (on.noise) {
        try { x = await cleanAI(x, n => setNote({ text: `Limpiando con IA… ${n}%` })) }
        catch (e) { console.error(e); warn = 'La limpieza con IA no funcionó en este navegador. Se aplicaron las demás mejoras.' }
      }
      setNote({ text: 'Mejorando…' })
      if (on.clear) x = await clarity(x)
      if (on.studio) x = await studio(x)
      if (on.silence) x = removeSilence(x)
      if (on.level) x = await level(x)
      setResult(toWav(x)); setNote(warn ? { error: true, text: warn } : {})
    } catch (e) { fail(e.message === 'largo' ? 'Usa un audio de menos de 10 minutos.' : 'No se pudo mejorar el audio.') }
    setBusy(false)
  }
  const name = `${audio?.name} - mejorado`.slice(0, 80)
  async function store() {
    setBusy(true); setNote({ text: 'Guardando…' })
    try {
      await db.uploadAudio(userId, audio.project_id, new File([result], `${name}.wav`, { type: 'audio/wav' }), { name })
      setNote({ text: 'Guardado como copia en el mismo proyecto. El original no cambió.' })
    } catch { fail('No se pudo guardar. El audio puede pesar más de 50 MB.') }
    setBusy(false)
  }
  if (!audio) return null

  return (
    <Page title="Editar y mejorar" sub={audio.name}>
      <div className="flex"><Btn onClick={() => history.back()}>Volver</Btn></div>
      <div className="grid gap-5 items-start lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5 min-w-0">
          <Card title="Antes">{original ? <Player blob={original} name="original" /> : <Note>Abriendo…</Note>}</Card>
          <Card title="Después">
            {result ? <>
              <Player blob={result} name="mejorado" />
              <div className="flex gap-3 flex-wrap">
                <Btn primary icon="save" disabled={busy} onClick={store}>Guardar copia</Btn>
                <Btn icon="down" onClick={async () => db.save(await toMp3(result), `${name}.mp3`)}>Descargar MP3</Btn>
                <Btn icon="down" onClick={() => db.save(result, `${name}.wav`)}>Descargar WAV</Btn>
              </div>
            </> : <Note>El audio mejorado aparecerá aquí.</Note>}
          </Card>
        </div>
        <Card title="Opciones">
          {OPTIONS.map(([k, t, d]) => (
            <button key={k} type="button" aria-pressed={on[k]} disabled={busy} onClick={() => setOn({ ...on, [k]: !on[k] })} className={`flex items-center justify-between gap-3 text-left p-3 rounded-[10px] bg-panel border ${on[k] ? 'border-v' : 'border-line'}`}>
              <span><span className="block text-sm font-semibold">{t}</span><span className="block text-xs text-mut mt-1">{d}</span></span>
              <span className={`shrink-0 w-11 h-6 rounded-full p-0.5 ${on[k] ? 'bg-v' : 'bg-line'}`}><span className={`block w-5 h-5 rounded-full bg-white transition-all ${on[k] ? 'ml-5' : ''}`} /></span>
            </button>
          ))}
          <Btn primary icon="mod" disabled={busy || !original || !Object.values(on).some(Boolean)} onClick={improve}>Mejorar audio</Btn>
          <Note error={note.error}>{note.text}</Note>
          <Btn icon="cut" disabled={busy} onClick={() => sendTo('editor', audio)}>Cortar y mezclar</Btn>
        </Card>
      </div>
    </Page>
  )
}
