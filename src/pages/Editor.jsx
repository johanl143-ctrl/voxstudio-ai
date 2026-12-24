import { useEffect, useRef, useState } from 'react'
import * as db from '../data'
import { RATE, decode, toWav, stretch, concat, clarity, denoise, removeSilence } from '../audio/dsp'
import { loadSession, saveSession } from '../audio/session'
import { toMp3 } from '../voice'
import Source from '../audio/Source'
import { peek, clear } from '../handoff'
import { time } from '../Player'
import { Btn, Card, IconBtn, Note, Page } from '../ui'

const uid = () => crypto.randomUUID()
const track = (name, music) => ({ id: uid(), name, music, volume: music ? 0.3 : 1, clips: [] })
const fresh = () => [track('Voz'), track('Voz 2'), track('Música', true)]
const clip = (buf, start) => ({ id: uid(), src: buf, speed: 1, buf, start })
const dur = c => c.buf.length / RATE
const end = tracks => Math.max(0, ...tracks.flatMap(t => t.clips.map(c => c.start + dur(c))))

function Wave({ buf }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d'), step = buf.length / c.width
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = getComputedStyle(c).color
    for (let i = 0; i < c.width; i += 3) {
      let m = 0
      for (let j = Math.floor(i * step); j < (i + 3) * step && j < buf.length; j += 16) m = Math.max(m, Math.abs(buf[j]))
      const h = Math.max(2, m * c.height)
      g.fillRect(i, (c.height - h) / 2, 2, h)
    }
  }, [buf])
  return <canvas ref={ref} width="900" height="64" className="w-full h-full pointer-events-none" />
}

export default function Editor({ userId }) {
  const [tracks, setTracks] = useState(null)
  const [trackId, setTrackId] = useState('')
  const [clipId, setClipId] = useState('')
  const [head, setHead] = useState(0)
  const [range, setRange] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const player = useRef(null), drag = useRef(null), timer = useRef(null), latest = useRef(null), dirty = useRef(false)
  const fail = text => setNote({ error: true, text })
  latest.current = tracks

  useEffect(() => {
    loadSession(userId).catch(() => null).then(async saved => {
      const t = saved ?? fresh(), sent = peek('editor')
      if (sent) {
        clear()
        try { const x = await decode(await db.audioBlob(sent.path)); t[0] = { ...t[0], clips: [...t[0].clips, clip(x, Math.max(0, ...t[0].clips.map(c => c.start + dur(c))))] }; dirty.current = true }
        catch { fail('No se pudo abrir ese audio.') }
      }
      setTracks(t); setTrackId(t[0].id)
    })
    return () => { stop(); if (dirty.current && latest.current) saveSession(userId, latest.current).catch(() => {}) }
  }, [])
  useEffect(() => {
    if (!tracks || !dirty.current) return
    const t = setTimeout(() => saveSession(userId, tracks).then(() => { if (latest.current === tracks) dirty.current = false }).catch(() => fail('No se pudo guardar la edición en este navegador.')), 700)
    return () => clearTimeout(t)
  }, [tracks])

  if (!tracks) return <Page title="Editor de audio" sub="Línea de tiempo multipista"><Note>Cargando…</Note></Page>

  const length = Math.max(30, Math.ceil(end(tracks) * 1.1))
  const sel = tracks.find(t => t.id === trackId) ?? tracks[0]
  const selClip = sel.clips.find(c => c.id === clipId)
  const change = fn => { stop(); dirty.current = true; setTracks(fn) }
  const patch = (id, fn) => change(list => list.map(t => t.id === id ? { ...t, ...fn(t) } : t))

  function stop() {
    clearInterval(timer.current)
    player.current?.close(); player.current = null
    setPlaying(false)
  }
  function play() {
    if (playing) return stop()
    const total = end(tracks), from = head >= total - 0.05 ? 0 : head, ctx = player.current = new AudioContext()
    for (const t of tracks) {
      const gain = ctx.createGain(); gain.gain.value = t.volume; gain.connect(ctx.destination)
      for (const c of t.clips) {
        if (c.start + dur(c) <= from) continue
        const b = ctx.createBuffer(1, c.buf.length, RATE); b.copyToChannel(c.buf, 0)
        const s = ctx.createBufferSource(); s.buffer = b; s.connect(gain)
        s.start(Math.max(0, c.start - from), Math.max(0, from - c.start))
      }
    }
    setPlaying(true)
    timer.current = setInterval(() => { const at = from + ctx.currentTime; if (at >= total) { stop(); setHead(0) } else setHead(at) }, 60)
  }
  async function add(blob, name, music) {
    setBusy(true); setNote({ text: 'Abriendo audio…' })
    try {
      const x = await decode(blob)
      if (x.length > RATE * 600) throw new Error('largo')
      let target = music ? tracks.find(t => t.music) : sel.music ? tracks[0] : sel
      const start = music ? 0 : Math.max(0, ...target.clips.map(c => c.start + dur(c)))
      if (music && target.clips.length) { target = track('Música 2', true); change(l => [...l, { ...target, clips: [clip(x, 0)] }]) }
      else patch(target.id, t => ({ clips: [...t.clips, clip(x, start)] }))
      setTrackId(target.id); setNote({})
    } catch (e) { fail(e.message === 'largo' ? 'Usa audios de menos de 10 minutos.' : 'No se pudo abrir ese audio.') }
    setBusy(false)
  }
  /* cortar: quita el fragmento marcado y junta lo que queda */
  function cut() {
    const [a, b] = range
    patch(sel.id, t => ({ clips: t.clips.flatMap(c => {
      const from = Math.max(a, c.start), to = Math.min(b, c.start + dur(c))
      if (to <= from) return c.start >= b ? [{ ...c, start: c.start - (b - a) }] : [c]
      const i = Math.round((from - c.start) * RATE), j = Math.round((to - c.start) * RATE), rest = concat([c.buf.subarray(0, i), c.buf.subarray(j)])
      return rest.length ? [{ ...clip(rest, Math.min(c.start, a)), id: c.id }] : []
    }) }))
    setRange(null); setHead(a)
  }
  const splittable = sel.clips.find(c => head > c.start + 0.05 && head < c.start + dur(c) - 0.05)
  function split() {
    const c = splittable, i = Math.round((head - c.start) * RATE)
    patch(sel.id, t => ({ clips: t.clips.flatMap(x => x.id === c.id ? [clip(c.buf.slice(0, i), c.start), clip(c.buf.slice(i), head)] : [x]) }))
  }
  function join() {
    const list = [...sel.clips].sort((a, b) => a.start - b.start)
    patch(sel.id, () => ({ clips: [clip(concat(list.map(c => c.buf)), list[0].start)] }))
  }
  function remove() {
    patch(sel.id, t => ({ clips: t.clips.filter(c => c.id !== clipId) })); setClipId('')
  }
  async function process(fn, message) {
    setBusy(true); setNote({ text: message }); stop()
    try {
      const done = []
      for (const c of sel.clips) done.push(clip(await fn(c.buf), c.start))
      patch(sel.id, () => ({ clips: done })); setNote({})
    } catch (e) { console.error(e); fail('No se pudo aplicar la limpieza.') }
    setBusy(false)
  }
  function setSpeed(v) {
    const id = selClip.id
    patch(sel.id, t => ({ clips: t.clips.map(c => c.id === id ? { ...c, speed: v, buf: stretch(c.src, 1 / v) } : c) }))
  }
  function mix() {
    const out = new Float32Array(Math.ceil(end(tracks) * RATE))
    for (const t of tracks) for (const c of t.clips) {
      const at = Math.round(c.start * RATE)
      for (let i = 0; i < c.buf.length && at + i < out.length; i++) out[at + i] += c.buf[i] * t.volume
    }
    let peak = 0
    for (const v of out) peak = Math.max(peak, Math.abs(v))
    return toWav(peak > 0.98 ? out.map(v => v * 0.98 / peak) : out)
  }
  async function exportAs(kind) {
    setBusy(true); setNote({ text: 'Exportando…' }); stop()
    try {
      const wav = mix()
      if (kind === 'project') {
        const p = (await db.listProjects())[0] ?? await db.createProject('Mezclas')
        await db.uploadAudio(userId, p.id, new File([wav], 'Mezcla.wav', { type: 'audio/wav' }), { name: 'Mezcla' })
        setNote({ text: `Guardado en "${p.name}".` })
      } else { db.save(kind === 'mp3' ? await toMp3(wav) : wav, `Mezcla.${kind}`); setNote({}) }
    } catch { fail('No se pudo exportar. Si es muy largo, descárgalo en MP3.') }
    setBusy(false)
  }

  /* marcar un fragmento arrastrando sobre la regla, mover clips arrastrándolos */
  const seconds = (e, el) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * length }
  const rulerDown = e => { e.currentTarget.setPointerCapture(e.pointerId); const at = seconds(e, e.currentTarget); drag.current = { at }; setHead(at); setRange(null); stop() }
  const rulerMove = e => { const d = drag.current; if (!d || d.clip) return; const to = seconds(e, e.currentTarget); if (Math.abs(to - d.at) > length / 200) setRange([Math.min(d.at, to), Math.max(d.at, to)]) }
  const clipDown = (e, t, c) => { e.currentTarget.setPointerCapture(e.pointerId); setTrackId(t.id); setClipId(c.id); drag.current = { clip: c.id, x: e.clientX, start: c.start, width: e.currentTarget.parentElement.getBoundingClientRect().width, scale: length } }
  const clipMove = (e, t) => {
    const d = drag.current
    if (!d?.clip || Math.abs(e.clientX - d.x) < 3 && !d.moved) return
    d.moved = true
    const start = Math.max(0, d.start + (e.clientX - d.x) / d.width * d.scale)
    patch(t.id, tr => ({ clips: tr.clips.map(c => c.id === d.clip ? { ...c, start } : c) }))
  }
  const up = () => { drag.current = null }
  const pct = s => `${s / length * 100}%`
  const empty = !tracks.some(t => t.clips.length)
  const volume = (t, label) => <input type="range" aria-label={label} min="0" max="2" step="0.05" value={t.volume} onChange={e => patch(t.id, () => ({ volume: +e.target.value }))} className="w-full accent-v" />

  return (
    <Page title="Editor de audio" sub="Línea de tiempo multipista">
      <Card>
        <div className="flex justify-between gap-3 flex-wrap items-center">
          <div className="flex gap-3 flex-wrap items-center">
            <IconBtn primary icon={playing ? 'pause' : 'play'} label={playing ? 'Pausar' : 'Reproducir'} disabled={empty || busy} onClick={play} />
            <IconBtn icon="stop" label="Detener" onClick={() => { stop(); setHead(0) }} />
            <Btn icon="cut" disabled={!range || busy} onClick={cut}>Cortar</Btn>
            <Btn disabled={!splittable || busy} onClick={split}>Dividir</Btn>
            <Btn disabled={sel.clips.length < 2 || busy} onClick={join}>Unir</Btn>
            <Btn icon="del" disabled={!selClip || busy} onClick={remove}>Eliminar</Btn>
          </div>
          <span className="text-sm tabular-nums text-mut">{time(head)} / {time(end(tracks))}</span>
        </div>
        <div className="flex gap-3 flex-wrap items-center">
          <Source label="Agregar voz" onPick={(b, n) => add(b, n)} onError={fail} disabled={busy} />
          <Source label="Música" onPick={(b, n) => add(b, n, true)} onError={fail} disabled={busy} />
        </div>
        <Note error={note.error}>{note.text}</Note>
      </Card>
      <div className="bg-card border border-line rounded-xl overflow-x-auto shrink-0">
        <div className="min-w-[640px]">
          <div className="flex pt-3">
            <div className="w-36 shrink-0" />
            <div data-ruler className="relative flex-1 h-7 mr-3 cursor-text touch-none select-none" onPointerDown={rulerDown} onPointerMove={rulerMove} onPointerUp={up}>
              {[0, 1, 2, 3, 4, 5].map(i => <span key={i} className="absolute text-[11px] text-mut" style={{ left: `${i * 18}%` }}>{time(length * i * 0.18)}</span>)}
              {range && <span className="absolute inset-y-0 bg-v/40 rounded" style={{ left: pct(range[0]), width: pct(range[1] - range[0]) }} />}
            </div>
          </div>
          {tracks.map(t => (
            <div key={t.id} className="flex border-t border-line">
              <div className={`w-36 shrink-0 p-3 flex flex-col gap-2 text-[13px] ${t.id === sel.id ? 'bg-v/10' : ''}`}>
                <button type="button" aria-pressed={t.id === sel.id} className="font-semibold text-left" onClick={() => { setTrackId(t.id); setClipId('') }}>{t.name}</button>
                {volume(t, `Volumen de ${t.name}`)}
              </div>
              <div className="relative flex-1 h-[84px] mr-3">
                {t.clips.map(c => <div key={c.id} data-clip onPointerDown={e => clipDown(e, t, c)} onPointerMove={e => clipMove(e, t)} onPointerUp={up}
                  className={`absolute top-2.5 h-16 rounded-lg bg-panel border overflow-hidden cursor-grab touch-none ${t.music ? 'text-v border-v' : 'text-c border-c'} ${c.id === clipId ? 'ring-2 ring-white' : ''}`}
                  style={{ left: pct(c.start), width: pct(dur(c)) }}><Wave buf={c.buf} /></div>)}
                {range && t.id === sel.id && <span className="absolute inset-y-0 bg-v/25 pointer-events-none" style={{ left: pct(range[0]), width: pct(range[1] - range[0]) }} />}
                <span className="absolute inset-y-0 w-px bg-white pointer-events-none" style={{ left: pct(head) }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2 items-start">
        <Card title={`Pista seleccionada: ${sel.name}`}>
          <label className="flex flex-col gap-1.5 text-xs text-mut"><span className="flex justify-between"><span>Volumen</span><span className="text-txt">{Math.round(sel.volume * 100)}%</span></span>{volume(sel, 'Volumen')}</label>
          <label className="flex flex-col gap-1.5 text-xs text-mut">Velocidad del fragmento
            <select aria-label="Velocidad" value={selClip?.speed ?? 1} disabled={!selClip || busy} onChange={e => setSpeed(+e.target.value)} className="h-10 rounded-lg border border-line bg-panel text-txt px-2 text-sm">{[0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5].map(v => <option key={v} value={v}>{v}x</option>)}</select>
          </label>
        </Card>
        <Card title="Limpieza">
          <div className="flex gap-3 flex-wrap">
            <Btn disabled={!sel.clips.length || busy} onClick={() => process(removeSilence, 'Eliminando silencios…')}>Eliminar silencios</Btn>
            <Btn disabled={!sel.clips.length || busy} onClick={() => process(denoise, 'Reduciendo ruido…')}>Reducir ruido</Btn>
            <Btn disabled={!sel.clips.length || busy} onClick={() => process(clarity, 'Mejorando claridad…')}>Mejorar claridad</Btn>
          </div>
        </Card>
      </div>
      <Card title="Exportar">
        <div className="flex gap-3 flex-wrap">
          <Btn primary icon="down" disabled={empty || busy} onClick={() => exportAs('mp3')}>Exportar MP3</Btn>
          <Btn icon="down" disabled={empty || busy} onClick={() => exportAs('wav')}>Exportar WAV</Btn>
          <Btn icon="save" disabled={empty || busy} onClick={() => exportAs('project')}>Guardar en proyecto</Btn>
          <Btn disabled={empty || busy} onClick={() => { const t = fresh(); change(() => t); setTrackId(t[0].id); setRange(null); setHead(0) }}>Vaciar editor</Btn>
        </div>
      </Card>
    </Page>
  )
}
