import { useEffect, useState } from 'react'
import * as db from '../data'
import { generate, toMp3 } from '../voice'
import { getVoices, GENDERS, label, form } from '../voices'
import Player from '../Player'
import { Btn, Card, Note, Page } from '../ui'

const STYLES = [['', 'Natural'], ['calm', 'Calmado'], ['content', 'Contento'], ['excited', 'Entusiasta'], ['confident', 'Seguro'], ['curious', 'Curioso'], ['affectionate', 'Cariñoso'], ['serene', 'Sereno'], ['sad', 'Triste'], ['angry', 'Enojado']]
/* acentos a ofrecer cuando la voz no trae los suyos */
const ACCENTS = { es: ['es-MX', 'es-ES'], en: ['en-US', 'en-GB'], pt: ['pt-BR', 'pt-PT'], fr: ['fr-FR', 'fr-CA'] }
let last = null

export default function Generate({ userId }) {
  const [voices, setVoices] = useState(null)
  const [f, setF] = useState(form)
  const [result, setResult] = useState(last?.userId === userId ? last.blob : null)
  const [projects, setProjects] = useState([])
  const [project, setProject] = useState('')
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const fail = text => setNote({ error: true, text })
  const set = (changes) => setF(prev => Object.assign(form, { ...prev, ...changes }) && { ...form })

  useEffect(() => {
    getVoices().then(setVoices).catch(e => fail(e.message))
    db.listProjects().then(p => { setProjects(p); setProject(p[0]?.id ?? '') }).catch(() => {})
  }, [])

  const all = voices ?? []
  const languages = [...new Set(all.map(v => v.language))].sort((a, b) => label(a).localeCompare(label(b)))
  const filtered = all.filter(v => v.language === f.language && (!f.gender || v.gender === f.gender))
  const voice = filtered.find(v => v.id === f.voice) ?? filtered[0]
  const locales = voice?.locales?.length ? voice.locales : ACCENTS[f.language] ?? []
  const locale = locales.includes(f.locale) ? f.locale : ''

  async function run() {
    setBusy(true); setNote({ text: 'Generando…' })
    try {
      const blob = await generate({ text: f.text, voice: voice.id, language: f.language, locale, emotion: f.emotion, speed: f.speed })
      last = { userId, blob }; setResult(blob); setNote({})
    } catch (e) { fail(e.message) }
    setBusy(false)
  }
  const title = () => f.text.trim().slice(0, 40).replace(/[\\/:*?"<>|\n]/g, ' ').trim() || 'Audio generado'
  async function download(kind) {
    try { db.save(kind === 'mp3' ? await toMp3(result) : result, `${title()}.${kind}`) }
    catch { fail('No se pudo preparar la descarga.') }
  }
  async function store() {
    setBusy(true); setNote({ text: 'Guardando…' })
    try {
      let id = project
      if (!id) { const p = await db.createProject('Voces generadas'); setProjects([p]); setProject(p.id); id = p.id }
      await db.uploadAudio(userId, id, new File([result], `${title()}.wav`, { type: 'audio/wav' }), { name: title() })
      setNote({ text: 'Guardado en tu proyecto.' })
    } catch { fail('No se pudo guardar.') }
    setBusy(false)
  }

  const Select = ({ label: l, value, onChange, children }) => <label className="flex flex-col gap-1.5 text-xs text-mut">{l}<select value={value} onChange={e => onChange(e.target.value)} className="h-10 rounded-lg border border-line bg-panel text-txt px-2 text-sm">{children}</select></label>

  return (
    <Page title="Generar voz" sub="Convierte texto en audio">
      <div className="grid gap-5 items-start lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5 min-w-0">
          <Card>
            <textarea aria-label="Texto" value={f.text} maxLength={5000} onChange={e => set({ text: e.target.value })} placeholder="Escribe o pega tu texto aquí" className="h-72 resize-none rounded-[10px] border border-line bg-panel p-4 text-base leading-relaxed" />
            <div className="flex justify-between items-center gap-3"><span className="text-xs text-mut">{f.text.length} / 5000 caracteres</span><Btn primary icon="gen" disabled={busy || !voice || !f.text.trim()} onClick={run}>Generar audio</Btn></div>
            <Note error={note.error}>{note.text}</Note>
          </Card>
          <Card title="Resultado">
            {result ? <>
              <Player blob={result} name="Audio generado" />
              <div className="flex gap-3 flex-wrap items-center">
                <Btn icon="down" onClick={() => download('mp3')}>Descargar MP3</Btn>
                <Btn icon="down" onClick={() => download('wav')}>Descargar WAV</Btn>
                <select aria-label="Proyecto" value={project} onChange={e => setProject(e.target.value)} className="h-10 max-w-48 rounded-lg border border-line bg-panel px-2 text-sm">{projects.length === 0 && <option value="">Voces generadas (nuevo)</option>}{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <Btn icon="save" disabled={busy} onClick={store}>Guardar en proyecto</Btn>
              </div>
            </> : <Note>Tu audio aparecerá aquí.</Note>}
          </Card>
        </div>
        <Card title="Voz" className="!gap-3">
          {Select({ label: 'Género', value: f.gender, onChange: v => set({ gender: v }), children: <><option value="">Todos</option>{Object.entries(GENDERS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</> })}
          {Select({ label: 'Voz', value: voice?.id ?? '', onChange: v => set({ voice: v }), children: filtered.length ? filtered.map(v => <option key={v.id} value={v.id}>{v.name}</option>) : <option value="">{voices ? 'No hay voces' : 'Sin voces todavía'}</option> })}
          {Select({ label: 'Idioma', value: f.language, onChange: v => set({ language: v, locale: '' }), children: (languages.length ? languages : ['es']).map(c => <option key={c} value={c}>{label(c)}</option>) })}
          {Select({ label: 'Acento', value: locale, onChange: v => set({ locale: v }), children: <><option value="">El de la voz</option>{locales.map(c => <option key={c} value={c}>{label(c)}</option>)}</> })}
          {Select({ label: 'Estilo', value: f.emotion, onChange: v => set({ emotion: v }), children: STYLES.map(([v, t]) => <option key={v} value={v}>{t}</option>) })}
          <label className="flex flex-col gap-1.5 text-xs text-mut"><span className="flex justify-between"><span>Velocidad</span><span className="text-txt">{f.speed.toFixed(1)}x</span></span><input type="range" min="0.6" max="1.5" step="0.1" value={f.speed} onChange={e => set({ speed: +e.target.value })} className="accent-v" /></label>
        </Card>
      </div>
    </Page>
  )
}
