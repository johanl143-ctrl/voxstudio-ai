import { useEffect, useState } from 'react'
import * as db from '../data'
import { preview, deleteVoice } from '../voice'
import { getVoices, resetVoices, useVoice, label, GENDERS } from '../voices'
import Player from '../Player'
import { Btn, Card, Delete, Field, Icon, IconBtn, Note, Page } from '../ui'

export default function Library() {
  const [voices, setVoices] = useState(null)
  const [favorites, setFavorites] = useState([])
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [language, setLanguage] = useState('')
  const [gender, setGender] = useState('')
  const [shown, setShown] = useState(24)
  const [sample, setSample] = useState(null)
  const [note, setNote] = useState({})
  const fail = text => setNote({ error: true, text })
  const load = () => getVoices().then(setVoices).catch(e => { setVoices([]); fail(e.message) })
  useEffect(() => { load(); db.listFavorites().then(setFavorites).catch(() => fail('No se pudieron cargar las favoritas.')) }, [])
  useEffect(() => setShown(24), [tab, q, language, gender])

  const all = voices ?? []
  const languages = [...new Set(all.map(v => v.language))].sort((a, b) => label(a).localeCompare(label(b)))
  const list = all.filter(v => (tab === 'all' || (tab === 'fav' ? favorites.includes(v.id) : v.cloned)) && (!language || v.language === language) && (!gender || v.gender === gender) && `${v.name} ${v.description}`.toLowerCase().includes(q.trim().toLowerCase()))

  async function toggle(v) {
    const on = !favorites.includes(v.id)
    try { await db.setFavorite(v.id, on); setFavorites(f => on ? [...f, v.id] : f.filter(x => x !== v.id)) } catch { fail('No se pudo guardar la favorita.') }
  }
  async function listen(v) {
    setNote({ text: 'Cargando muestra…' })
    try { setSample({ id: v.id, blob: await preview(v.id) }); setNote({}) } catch (e) { setSample(null); fail(e.message) }
  }
  async function remove(v) {
    try { await deleteVoice(v.id); resetVoices(); await load(); setNote({ text: 'Modelo eliminado.' }) } catch (e) { fail(e.message) }
  }
  const select = (l, value, onChange, options) => <label className="flex flex-col gap-1.5 text-xs text-mut">{l}<select value={value} onChange={e => onChange(e.target.value)} className="h-10 rounded-lg border border-line bg-panel text-txt px-2 text-sm"><option value="">Todos</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>

  return (
    <Page title="Biblioteca de voces" sub="Voces disponibles, favoritas y clonadas">
      <div className="flex gap-3 flex-wrap">{[['all', 'Disponibles'], ['fav', 'Favoritas'], ['mine', 'Clonadas']].map(([v, t]) => <Btn key={v} aria-pressed={tab === v} className={tab === v ? '!bg-v/20 !border-v' : '!bg-panel'} onClick={() => setTab(v)}>{t}</Btn>)}</div>
      <div className="grid gap-3 items-end grid-cols-2 md:grid-cols-[2fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1"><Field label="Buscar" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre de la voz" /></div>
        {select('Idioma', language, setLanguage, languages.map(c => [c, label(c)]))}
        {select('Género', gender, setGender, Object.entries(GENDERS))}
      </div>
      <Note error={note.error}>{note.text}</Note>
      {voices === null ? <Note>Cargando voces…</Note> : list.length === 0 && <Note>No hay voces para mostrar.</Note>}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {list.slice(0, shown).map(v => (
          <Card key={v.id} className="!gap-3">
            <div className="flex justify-between items-center">
              <IconBtn primary icon="play" label={`Escuchar ${v.name}`} onClick={() => listen(v)} />
              <div className="flex gap-2">
                {v.cloned && <Delete label={`Eliminar ${v.name}`} onConfirm={() => remove(v)} />}
                <button type="button" aria-label={`Favorita: ${v.name}`} aria-pressed={favorites.includes(v.id)} onClick={() => toggle(v)} className={`w-10 h-10 flex items-center justify-center ${favorites.includes(v.id) ? 'text-c' : 'text-mut'}`}><Icon n="star" /></button>
              </div>
            </div>
            <div className="min-w-0"><div className="font-semibold truncate">{v.name}</div><div className="text-xs text-mut mt-1 truncate">{[label(v.language), GENDERS[v.gender]].filter(Boolean).join(' · ')}</div></div>
            {sample?.id === v.id && <Player blob={sample.blob} name={v.name} />}
            <Btn onClick={() => useVoice(v)}>Usar voz</Btn>
          </Card>
        ))}
      </div>
      {list.length > shown && <Btn className="self-center" onClick={() => setShown(shown + 24)}>Ver más</Btn>}
    </Page>
  )
}
