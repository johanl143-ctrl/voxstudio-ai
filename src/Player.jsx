import { useEffect, useRef, useState } from 'react'
import { IconBtn } from './ui'

export const time = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

async function analyse(blob) {
  const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer())
  const x = buf.getChannelData(0), n = 100, step = Math.floor(x.length / n) || 1
  const peaks = Array.from({ length: n }, (_, i) => { let m = 0; for (let j = i * step; j < (i + 1) * step && j < x.length; j += 8) m = Math.max(m, Math.abs(x[j])); return m })
  const top = Math.max(...peaks, 0.01)
  return { peaks: peaks.map(v => v / top), duration: buf.duration }
}

/* reproductor con forma de onda: se puede tocar para saltar */
export default function Player({ blob, name, onDuration }) {
  const [data, setData] = useState({ peaks: [], duration: 0 })
  const [url, setUrl] = useState('')
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(0)
  const audio = useRef(null)
  useEffect(() => {
    const u = URL.createObjectURL(blob); setUrl(u); setAt(0); setOn(false)
    let alive = true
    analyse(blob).then(d => { if (alive) { setData(d); onDuration?.(d.duration) } }).catch(() => {})
    return () => { alive = false; URL.revokeObjectURL(u) }
  }, [blob])
  const seek = v => { audio.current.currentTime = v; setAt(v) }
  return (
    <div className="flex items-center gap-3 p-3 rounded-[10px] bg-panel border border-line">
      <IconBtn primary icon={on ? 'pause' : 'play'} label={`Reproducir ${name}`} onClick={() => on ? audio.current.pause() : audio.current.play()} />
      <div className="relative flex-1 min-w-0 h-8 flex items-center gap-px">
        {data.peaks.map((v, i) => <i key={i} className={`flex-1 rounded-sm ${i / data.peaks.length < at / (data.duration || 1) ? 'bg-c' : 'bg-mut'}`} style={{ height: `${Math.max(8, v * 100)}%` }} />)}
        <input type="range" aria-label="Posición" min="0" max={data.duration || 0} step="0.01" value={at} onChange={e => seek(+e.target.value)} className="absolute inset-0 w-full opacity-0 cursor-pointer" />
      </div>
      <span className="text-xs text-mut tabular-nums">{time(at)} / {time(data.duration)}</span>
      {url && <audio ref={audio} src={url} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0) }} onTimeUpdate={e => setAt(e.target.currentTime)} />}
    </div>
  )
}
