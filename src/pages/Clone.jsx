import { useEffect, useRef, useState } from 'react'
import * as db from '../data'
import { cloneVoice, deleteVoice } from '../voice'
import { getVoices, resetVoices, useVoice, label } from '../voices'
import Player, { time } from '../Player'
import { Btn, Card, Delete, Field, IconBtn, Note, Page } from '../ui'

const LANGS = ['es', 'en', 'pt', 'fr', 'it', 'de']

export default function Clone() {
  const [file, setFile] = useState(null)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [f, setF] = useState({ name: '', description: '', language: 'es', consent: false })
  const [models, setModels] = useState([])
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const input = useRef(null), rec = useRef(null), alive = useRef(true)
  const fail = text => setNote({ error: true, text })
  const set = c => setF(p => ({ ...p, ...c }))
  const load = () => db.listModels().then(setModels).catch(() => fail('No se pudieron cargar tus modelos.'))

  function release() {
    const r = rec.current; if (!r) return
    rec.current = null; clearInterval(r.timer); r.media.onstop = null
    if (r.media.state !== 'inactive') r.media.stop()
    r.stream.getTracks().forEach(t => t.stop())
  }
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; release() } }, [])

  function stop() {
    const r = rec.current; if (!r) return
    r.media.onstop = () => { const blob = new Blob(r.chunks, { type: r.media.mimeType.split(';')[0] }); release(); setRecording(false); setFile(blob) }
    r.media.stop()
  }
  async function record() {
    if (rec.current) return stop()
    setNote({})
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current || rec.current) return stream.getTracks().forEach(t => t.stop())
      const media = new MediaRecorder(stream), chunks = [], since = Date.now()
      media.ondataavailable = e => chunks.push(e.data); media.start()
      setFile(null); setSeconds(0); setRecording(true)
      rec.current = { media, stream, chunks, timer: setInterval(() => { const s = (Date.now() - since) / 1000; setSeconds(s); if (s >= 15) stop() }, 250) }
    } catch { fail('No se pudo usar el micrófono. Sube un audio.') }
  }
  async function create(e) {
    e.preventDefault(); setBusy(true); setNote({ text: 'Creando modelo…' })
    try {
      await cloneVoice({ file, name: f.name.trim(), description: f.description.trim(), language: f.language })
      resetVoices(); setFile(null); set({ name: '', description: '', consent: false }); setNote({ text: 'Modelo creado.' })
    } catch (err) { fail(err.name === 'EncodingError' ? 'No se pudo leer ese audio.' : err.message) }
    await load(); setBusy(false)
  }
  async function remove(m) {
    try { await deleteVoice(m.provider_voice_id); resetVoices(); setNote({ text: 'Modelo eliminado.' }) } catch (err) { fail(err.message) }
    await load()
  }
  async function use(m) {
    try { const v = (await getVoices()).find(x => x.id === m.provider_voice_id); if (v) useVoice(v); else fail('La voz todavía no está disponible.') } catch (err) { fail(err.message) }
  }

  return (
    <Page title="Clonar voz" sub="Crea un modelo de voz personal">
      <div className="grid gap-5 items-start lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <form onSubmit={create} className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold">1. Muestra de voz</h2>
            <div className="border border-dashed border-[#4A5263] rounded-[10px] p-6 flex flex-col items-center gap-3 text-[13px] text-mut text-center">
              <span>{recording ? `Grabando ${time(seconds)} (máximo 00:15)` : 'Sube un audio o graba una muestra de 5 a 15 segundos'}</span>
              <div className="flex gap-3 flex-wrap justify-center">
                <Btn icon="up" disabled={recording} onClick={() => input.current.click()}>Subir archivo</Btn>
                <Btn icon={recording ? 'stop' : 'mic'} onClick={record}>{recording ? 'Detener' : 'Grabar muestra'}</Btn>
              </div>
              <input ref={input} type="file" accept="audio/*" hidden onChange={e => { const x = e.target.files[0]; e.target.value = ''; if (x) x.size > 20 * 1024 * 1024 ? fail('El archivo pesa más de 20 MB.') : (setNote({}), setFile(x)) }} />
            </div>
            {file && <div className="flex items-center gap-2"><div className="flex-1 min-w-0"><Player blob={file} name="muestra" /></div><IconBtn icon="del" label="Quitar muestra" onClick={() => setFile(null)} /></div>}
            <h2 className="text-sm font-semibold">2. Datos del modelo</h2>
            <Field label="Nombre" value={f.name} onChange={e => set({ name: e.target.value })} placeholder="Mi voz" maxLength={60} required />
            <Field label="Descripción" value={f.description} onChange={e => set({ description: e.target.value })} placeholder="Voz para mis videos" maxLength={200} />
            <label className="flex flex-col gap-1.5 text-xs text-mut">Idioma de la muestra<select value={f.language} onChange={e => set({ language: e.target.value })} className="h-10 rounded-lg border border-line bg-panel text-txt px-2 text-sm">{LANGS.map(l => <option key={l} value={l}>{label(l)}</option>)}</select></label>
            <h2 className="text-sm font-semibold">3. Autorización</h2>
            <label className="flex gap-2.5 text-[13px] leading-normal"><input type="checkbox" checked={f.consent} onChange={e => set({ consent: e.target.checked })} className="w-[18px] h-[18px] shrink-0 accent-v" />Confirmo que es mi voz o que tengo permiso escrito de su dueño para clonarla.</label>
            <div><Btn primary icon="clone" type="submit" disabled={busy || !file || !f.consent || !f.name.trim()}>Crear modelo</Btn></div>
          </form>
          <Note error={note.error}>{note.text}</Note>
        </Card>
        <Card title="Mis modelos">
          {models.length === 0 && <Note>Todavía no tienes modelos.</Note>}
          {models.map(m => (
            <div key={m.id} className="flex items-center gap-2.5">
              <div className="flex-1 min-w-0"><div className="text-[13px] font-semibold truncate">{m.name}</div><div className="text-xs text-mut truncate">{m.description || label(m.language)}</div></div>
              <IconBtn icon="gen" label={`Usar ${m.name}`} onClick={() => use(m)} />
              <Delete label={`Eliminar ${m.name}`} onConfirm={() => remove(m)} />
            </div>
          ))}
        </Card>
      </div>
    </Page>
  )
}
