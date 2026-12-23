import { useCallback, useEffect, useRef, useState } from 'react'
import { zip } from 'fflate'
import * as db from '../data'
import AudioRow from '../AudioRow'
import { Btn, Card, Delete, Icon, IconBtn, Note, Page } from '../ui'

export default function Projects({ userId }) {
  const [projects, setProjects] = useState(null)
  const [current, setCurrent] = useState(null)
  const [audios, setAudios] = useState([])
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const fail = text => setNote({ error: true, text })

  const load = useCallback(async () => {
    const list = await db.listProjects(); setProjects(list)
    setAudios(await db.listAudios(current))
  }, [current])
  useEffect(() => { load().catch(() => fail('No se pudieron cargar los proyectos.')) }, [load])

  async function run(work, message, errorText) {
    setBusy(true); setNote({ text: message })
    try { await work(); setNote({}) } catch (e) { fail(e.message?.startsWith('"') ? e.message : errorText) }
    await load().catch(() => {}); setBusy(false)
  }
  const create = () => run(async () => { const p = await db.createProject('Proyecto nuevo'); setCurrent(p.id) }, 'Creando…', 'No se pudo crear el proyecto.')
  const importFiles = files => run(async () => { for (const f of files) await db.uploadAudio(userId, current, f) }, 'Subiendo…', 'No se pudo subir el audio.')
  const exportProject = p => run(async () => {
    const list = await db.listAudios(p.id), files = {}
    if (!list.length) throw new Error('"' + p.name + '" no tiene audios para exportar.')
    for (const [i, a] of list.entries()) files[`${i + 1} - ${a.name.replace(/[\\/:*?"<>|]/g, '')}.${a.path.split('.').pop()}`] = new Uint8Array(await (await db.audioBlob(a.path)).arrayBuffer())
    const data = await new Promise((ok, no) => zip(files, { level: 0 }, (err, out) => err ? no(err) : ok(out)))
    db.save(new Blob([data], { type: 'application/zip' }), `${p.name}.zip`)
  }, 'Preparando archivo…', 'No se pudo exportar el proyecto.')
  const selected = projects?.find(p => p.id === current)

  return (
    <Page title="Mis proyectos" sub="Organiza todos tus trabajos">
      <div className="flex gap-3 flex-wrap items-center">
        <Btn primary icon="plus" onClick={create} disabled={busy}>Crear proyecto</Btn>
        <Btn icon="up" onClick={() => input.current.click()} disabled={busy || !current}>Importar</Btn>
        {!current && <span className="text-xs text-mut">Abre un proyecto para importar audios.</span>}
        <input ref={input} type="file" accept="audio/*" multiple hidden onChange={e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importFiles(f) }} />
      </div>
      <Note error={note.error}>{note.text}</Note>
      <div className="grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Proyectos">
          {projects?.length === 0 && <Note>Todavía no tienes proyectos.</Note>}
          {projects?.map(p => (
            <div key={p.id} className={`flex flex-wrap items-center gap-3 p-3.5 rounded-[10px] bg-panel border ${p.id === current ? 'border-v' : 'border-line'}`}>
              <span className="text-c"><Icon n="proj" s={22} /></span>
              <div className="flex-1 min-w-32">
                <input aria-label="Nombre del proyecto" key={p.name} defaultValue={p.name} maxLength={80} className="w-full bg-transparent font-semibold text-sm rounded focus:bg-bg focus:px-2"
                  onKeyDown={e => e.key === 'Enter' && e.target.blur()}
                  onBlur={e => { const n = e.target.value.trim(); if (n && n !== p.name) run(() => db.renameProject(p.id, n), 'Guardando…', 'No se pudo guardar el nombre.'); else e.target.value = p.name }} />
                <div className="text-xs text-mut mt-1">{p.audios[0].count} {p.audios[0].count === 1 ? 'audio' : 'audios'} · Guardado automáticamente</div>
              </div>
              <Btn onClick={() => setCurrent(p.id === current ? null : p.id)}>{p.id === current ? 'Cerrar' : 'Abrir'}</Btn>
              <IconBtn icon="down" label={`Exportar ${p.name}`} disabled={busy} onClick={() => exportProject(p)} />
              <Delete label={`Eliminar ${p.name}`} onConfirm={() => run(async () => { await db.deleteProject(p.id); if (current === p.id) setCurrent(null) }, 'Eliminando…', 'No se pudo eliminar el proyecto.')} />
            </div>
          ))}
        </Card>
        <Card title={selected ? `Audios de ${selected.name}` : 'Historial de audios'}>
          {audios.length === 0 && <Note>No hay audios todavía.</Note>}
          {audios.map(a => <AudioRow key={a.id} audio={a} onError={fail} onDelete={x => run(() => db.deleteAudio(x), 'Eliminando…', 'No se pudo eliminar el audio.')} />)}
        </Card>
      </div>
    </Page>
  )
}
