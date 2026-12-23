/* elegir un audio: desde el equipo o desde mis proyectos */
import { useEffect, useRef, useState } from 'react'
import * as db from '../data'
import { Btn } from '../ui'

export default function Source({ onPick, onError, disabled, label = 'Importar audio' }) {
  const [audios, setAudios] = useState([])
  const input = useRef(null)
  useEffect(() => { db.listAudios().then(setAudios).catch(() => {}) }, [])
  async function fromProject(id) {
    const a = audios.find(x => x.id === id)
    if (!a) return
    try { onPick(await db.audioBlob(a.path), a.name) } catch { onError('No se pudo abrir ese audio.') }
  }
  return (
    <div className="flex gap-3 flex-wrap items-center">
      <Btn icon="up" disabled={disabled} onClick={() => input.current.click()}>{label}</Btn>
      <input ref={input} type="file" accept="audio/*" hidden onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) onPick(f, f.name.replace(/\.[^.]+$/, '')) }} />
      {audios.length > 0 && <select aria-label="Abrir de mis proyectos" value="" disabled={disabled} onChange={e => fromProject(e.target.value)} className="h-10 max-w-56 rounded-lg border border-line bg-panel px-2 text-sm"><option value="">Abrir de mis proyectos</option>{audios.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
    </div>
  )
}
