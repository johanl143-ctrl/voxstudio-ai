import { useState } from 'react'
import * as db from '../data'
import { decode, toWav, pitch, stretch, effect, normalize } from '../audio/dsp'
import { toMp3 } from '../voice'
import Source from '../audio/Source'
import Player from '../Player'
import { Btn, Card, Note, Page } from '../ui'

/* masculina / femenina: cambio de tono y timbre hecho en el navegador */
const TYPES = { Original: 1, Masculina: 0.8, Femenina: 1.3 }
let memory = { type: 'Original', tone: 0, speed: 1, style: 'Natural' }

export default function Modifier({ userId }) {
  const [original, setOriginal] = useState(memory.userId === userId ? memory.original : null)
  const [result, setResult] = useState(memory.userId === userId ? memory.result : null)
  const [s, setS] = useState(memory)
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const fail = text => setNote({ error: true, text })
  const set = c => setS(memory = { ...memory, ...s, ...c })

  const pick = (blob, name) => {
    if (blob.size > 50 * 1024 * 1024) return fail('El audio pesa más de 50 MB.')
    const o = { blob, name }; memory = { ...memory, userId, original: o, result: null }; setOriginal(o); setResult(null); setNote({})
  }
  async function transform() {
    setBusy(true); setNote({ text: 'Transformando…' })
    try {
      let x = await decode(original.blob)
      if (x.length > 44100 * 600) throw new Error('largo')
      await new Promise(r => setTimeout(r, 30))
      x = pitch(x, TYPES[s.type] * 2 ** (s.tone / 12))
      x = stretch(x, 1 / s.speed)
      x = normalize(await effect(x, s.style))
      const r = { blob: toWav(x), name: `${original.name} - ${s.type === 'Original' ? 'modificada' : s.type.toLowerCase()}`.slice(0, 80) }
      memory = { ...memory, userId, result: r }; setResult(r); setNote({})
    } catch (e) { fail(e.message === 'largo' ? 'Usa un audio de menos de 10 minutos.' : 'No se pudo transformar ese audio.') }
    setBusy(false)
  }
  async function store() {
    setBusy(true); setNote({ text: 'Guardando…' })
    try {
      const project = (await db.listProjects())[0] ?? await db.createProject('Voces modificadas')
      await db.uploadAudio(userId, project.id, new File([result.blob], `${result.name}.wav`, { type: 'audio/wav' }), { name: result.name })
      setNote({ text: `Guardado en "${project.name}".` })
    } catch { fail('No se pudo guardar. El audio puede pesar más de 50 MB.') }
    setBusy(false)
  }
  const slider = (label, value, text, props) => <label className="flex flex-col gap-1.5 text-xs text-mut"><span className="flex justify-between"><span>{label}</span><span className="text-txt">{text}</span></span><input type="range" aria-label={label} value={value} className="accent-v" {...props} /></label>

  return (
    <Page title="Modificador de voz" sub="Cambia la voz sin cambiar lo que dices">
      <div className="grid gap-5 items-start lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5 min-w-0">
          <Card title="Grabación original">
            {original ? <Player blob={original.blob} name="Original" /> : <Note>Importa o abre una grabación.</Note>}
            <div className="flex gap-3 flex-wrap"><Source onPick={pick} onError={fail} disabled={busy} /><Btn icon="mic" onClick={() => location.hash = 'grabar'}>Grabar</Btn></div>
          </Card>
          <Card title="Resultado">
            {result ? <>
              <Player blob={result.blob} name="Transformada" />
              <div className="flex gap-3 flex-wrap">
                <Btn icon="save" disabled={busy} onClick={store}>Guardar en proyecto</Btn>
                <Btn icon="down" onClick={async () => db.save(await toMp3(result.blob), `${result.name}.mp3`)}>Descargar MP3</Btn>
                <Btn icon="down" onClick={() => db.save(result.blob, `${result.name}.wav`)}>Descargar WAV</Btn>
              </div>
            </> : <Note>El audio transformado aparecerá aquí.</Note>}
          </Card>
        </div>
        <Card title="Tipo de voz">
          <div className="flex gap-2 flex-wrap">{Object.keys(TYPES).map(t => <Btn key={t} aria-pressed={s.type === t} className={s.type === t ? '!bg-v/20 !border-v' : '!bg-panel'} onClick={() => set({ type: t })}>{t}</Btn>)}</div>
          <h2 className="text-sm font-semibold">Ajustes</h2>
          {slider('Tono', s.tone, s.tone > 0 ? `+${s.tone}` : s.tone, { min: -6, max: 6, step: 1, onChange: e => set({ tone: +e.target.value }) })}
          {slider('Velocidad', s.speed, `${s.speed.toFixed(1)}x`, { min: 0.6, max: 1.5, step: 0.1, onChange: e => set({ speed: +e.target.value }) })}
          <label className="flex flex-col gap-1.5 text-xs text-mut">Estilo de interpretación<select value={s.style} onChange={e => set({ style: e.target.value })} className="h-10 rounded-lg border border-line bg-panel text-txt px-2 text-sm">{['Natural', 'Podcast', 'Radio', 'Eco', 'Robot'].map(x => <option key={x}>{x}</option>)}</select></label>
          <Btn primary icon="mod" disabled={busy || !original} onClick={transform}>Transformar</Btn>
          <Note error={note.error}>{note.text}</Note>
        </Card>
      </div>
    </Page>
  )
}
