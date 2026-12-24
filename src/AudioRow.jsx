import { useState } from 'react'
import { audioBlob, save } from './data'
import { IconBtn, Delete } from './ui'
import Player, { time } from './Player'
import { sendTo } from './handoff'


export default function AudioRow({ audio, onDelete, onError }) {
  const [blob, setBlob] = useState(null)
  async function open() {
    if (blob) return setBlob(null)
    try { setBlob(await audioBlob(audio.path)) } catch { onError('No se pudo abrir el audio.') }
  }
  async function download() {
    try { save(await audioBlob(audio.path), `${audio.name}.${audio.path.split('.').pop()}`) }
    catch { onError('No se pudo descargar el audio.') }
  }
  return (
    <div className="flex flex-col gap-2">
    <div className="flex items-center gap-3 p-3 rounded-[10px] bg-panel border border-line">
      <IconBtn primary icon={blob ? 'stop' : 'play'} label={blob ? `Cerrar ${audio.name}` : `Abrir ${audio.name}`} onClick={open} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{audio.name}</div>
        <div className="text-xs text-mut">{new Date(audio.created_at).toLocaleDateString('es')}{audio.duration_seconds ? ` · ${time(audio.duration_seconds)}` : ''}</div>
      </div>
      <IconBtn icon="mod" label={`Editar y mejorar ${audio.name}`} onClick={() => sendTo('mejorar', audio)} />
      <IconBtn icon="down" label={`Descargar ${audio.name}`} onClick={download} />
      {onDelete && <Delete label={`Borrar ${audio.name}`} onConfirm={() => onDelete(audio)} />}
    </div>
    {blob && <Player blob={blob} name={audio.name} />}
    </div>
  )
}
