import { useEffect, useRef, useState } from 'react'
import * as db from '../data'
import Player, { time } from '../Player'
import { Btn, Card, IconBtn, Note, Page } from '../ui'

const BARS = 90
let draft = null /* la grabación sin guardar se conserva al cambiar de sección */
addEventListener('beforeunload', e => { if (draft && !draft.saved) e.preventDefault() })

export default function Record({ userId }) {
  const [state, setState] = useState('idle') // idle | recording | paused
  const [clip, setClip] = useState(draft?.userId === userId ? draft : null)
  const [name, setName] = useState(clip?.name ?? '')
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState(Array(BARS).fill(0))
  const [mics, setMics] = useState([])
  const [mic, setMic] = useState('')
  const [gain, setGain] = useState(100)
  const [projects, setProjects] = useState([])
  const [project, setProject] = useState('')
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const rec = useRef(null), alive = useRef(true), starting = useRef(false), duration = useRef(0), input = useRef(null)
  const fail = text => setNote({ error: true, text })
  const keep = c => { draft = c && { ...c, userId }; setClip(draft); setName(c?.name ?? '') }

  const listMics = async () => setMics((await navigator.mediaDevices?.enumerateDevices() ?? []).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default'))
  useEffect(() => {
    alive.current = true
    listMics().catch(() => {})
    db.listProjects().then(p => { setProjects(p); setProject(p[0]?.id ?? '') }).catch(() => fail('No se pudieron cargar tus proyectos.'))
    return () => { alive.current = false; release() }
  }, [])

  function release() {
    const r = rec.current; if (!r) return
    rec.current = null; clearInterval(r.timer); r.media.onstop = null
    if (r.media.state !== 'inactive') r.media.stop()
    r.stream.getTracks().forEach(t => t.stop()); r.ctx.close()
  }
  async function start() {
    if (rec.current || starting.current) return
    starting.current = true; setNote({})
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: mic ? { deviceId: { exact: mic } } : true })
      if (!alive.current) return stream.getTracks().forEach(t => t.stop())
      const ctx = new AudioContext(), vol = ctx.createGain(), an = ctx.createAnalyser(), out = ctx.createMediaStreamDestination()
      vol.gain.value = gain / 100; an.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(vol); vol.connect(an); vol.connect(out)
      const media = new MediaRecorder(out.stream), chunks = [], buf = new Float32Array(1024)
      const r = rec.current = { media, stream, ctx, vol, chunks, ms: 0, since: performance.now() }
      media.ondataavailable = e => chunks.push(e.data)
      media.start()
      r.timer = setInterval(() => {
        if (media.state !== 'recording') return
        an.getFloatTimeDomainData(buf)
        const peak = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
        setLevels(l => [...l.slice(1), Math.min(1, peak * 2)])
        setSeconds((r.ms + performance.now() - r.since) / 1000)
      }, 80)
      keep(null); setSeconds(0); setLevels(Array(BARS).fill(0)); setState('recording')
      listMics().catch(() => {})
    } catch { fail('No se pudo usar el micrófono. Revisa el permiso del navegador o importa un audio.') }
    finally { starting.current = false }
  }
  function pause() {
    const r = rec.current
    if (r.media.state === 'recording') { r.ms += performance.now() - r.since; r.media.pause(); setState('paused') }
    else { r.since = performance.now(); r.media.resume(); setState('recording') }
  }
  function stop() {
    const r = rec.current; if (!r) return
    r.media.onstop = () => {
      const blob = new Blob(r.chunks, { type: r.media.mimeType.split(';')[0] })
      release(); setState('idle'); keep({ blob, name: `Grabación ${new Date().toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })}` })
    }
    r.media.stop()
  }
  const repeat = () => { release(); setState('idle'); keep(null); start() }
  const setVolume = v => { setGain(v); if (rec.current) rec.current.vol.gain.value = v / 100 }
  function importFile(f) {
    if (!f.type.startsWith('audio/')) return fail('Ese archivo no es un audio.')
    setNote({}); keep({ blob: f, name: f.name.replace(/\.[^.]+$/, '').slice(0, 80) })
  }
  async function store() {
    setBusy(true); setNote({ text: 'Guardando…' })
    try {
      let id = project
      if (!id) { const p = await db.createProject('Mis grabaciones'); setProjects([p]); setProject(p.id); id = p.id }
      const clean = name.trim() || 'Grabación'
      const ext = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg' }[clip.blob.type] ?? clip.blob.name?.split('.').pop() ?? 'audio'
      await db.uploadAudio(userId, id, new File([clip.blob], `${clean}.${ext}`, { type: clip.blob.type }), { name: clean, duration: duration.current })
      draft = { ...draft, saved: true }; setNote({ text: 'Guardado en tu proyecto.' })
    } catch (e) { fail(e.message?.startsWith('"') ? e.message : 'No se pudo guardar. Inténtalo de nuevo.') }
    setBusy(false)
  }
  const idle = state === 'idle'
  const select = 'h-10 rounded-lg border border-line bg-panel text-txt px-2 text-sm'

  return (
    <Page title="Grabar audio" sub="Estudio de grabación">
      <div className="grid gap-5 items-start lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5 min-w-0">
          <Card className="items-center !gap-7 !py-10">
            <div className="text-[56px] leading-none font-semibold tabular-nums">{time(seconds)}</div>
            <div className="text-xs font-semibold text-c h-4">{state === 'recording' ? 'Grabando' : state === 'paused' ? 'En pausa' : ''}</div>
            <div className="flex items-center gap-0.5 h-[110px] w-full" aria-hidden="true">{levels.map((v, i) => <i key={i} className="flex-1 rounded-sm bg-c" style={{ height: `${Math.max(3, v * 100)}%` }} />)}</div>
            <div className="flex gap-3">
              <IconBtn primary icon="mic" label="Grabar" disabled={!idle} onClick={start} />
              <IconBtn icon={state === 'paused' ? 'play' : 'pause'} label={state === 'paused' ? 'Continuar' : 'Pausar'} disabled={idle} onClick={pause} />
              <IconBtn icon="stop" label="Detener" disabled={idle} onClick={stop} />
              <IconBtn icon="redo" label="Repetir" disabled={idle && !clip} onClick={repeat} />
            </div>
          </Card>
          <Card title="Escuchar">
            {clip ? <>
              <input aria-label="Nombre del audio" value={name} maxLength={80} onChange={e => { setName(e.target.value); draft = { ...draft, name: e.target.value, saved: false } }} className="h-10 rounded-lg border border-line bg-panel px-3 text-sm" />
              <Player blob={clip.blob} name={name} onDuration={d => duration.current = d} />
              <div><Btn icon="down" onClick={() => db.save(clip.blob, `${name || 'Grabación'}.${clip.blob.type.split('/')[1]?.replace('mpeg', 'mp3') || 'audio'}`)}>Descargar</Btn></div>
            </> : <Note>Graba o importa un audio para escucharlo.</Note>}
          </Card>
        </div>
        <Card title="Entrada">
          <label className="flex flex-col gap-1.5 text-xs text-mut">Micrófono
            <select value={mic} disabled={!idle} onChange={e => setMic(e.target.value)} className={select}><option value="">Predeterminado</option>{mics.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Micrófono ${i + 1}`}</option>)}</select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-mut"><span className="flex justify-between"><span>Nivel</span><span className="text-txt">{gain}%</span></span>
            <input type="range" min="0" max="200" value={gain} onChange={e => setVolume(+e.target.value)} className="accent-v" />
          </label>
          <Btn icon="up" disabled={!idle} onClick={() => input.current.click()}>Importar audio</Btn>
          <input ref={input} type="file" accept="audio/*" hidden onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f) }} />
          <label className="flex flex-col gap-1.5 text-xs text-mut">Proyecto
            <select value={project} onChange={e => setProject(e.target.value)} className={select}>{projects.length === 0 && <option value="">Mis grabaciones (nuevo)</option>}{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </label>
          <Btn primary icon="save" disabled={!clip || busy} onClick={store}>Guardar en proyecto</Btn>
          <Note error={note.error}>{note.text}</Note>
        </Card>
      </div>
    </Page>
  )
}
