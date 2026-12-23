import { useEffect, useState } from 'react'
import * as db from '../data'
import { supabase } from '../supabase'
import { Btn, Card, Field, Note, Page } from '../ui'

export default function Settings({ userId }) {
  const [profile, setProfile] = useState(null)
  const [name, setName] = useState('')
  const [used, setUsed] = useState(null)
  const [users, setUsers] = useState([])
  const [note, setNote] = useState({})
  const fail = () => setNote({ error: true, text: 'No se pudo completar. Inténtalo de nuevo.' })
  useEffect(() => {
    (async () => {
      const p = await db.getProfile(userId); setProfile(p); setName(p.name); setUsed(await db.usage())
      if (p.role === 'admin') setUsers(await db.listUsers())
    })().catch(fail)
  }, [userId])
  const submit = e => { e.preventDefault(); db.saveName(userId, name.trim()).then(() => setNote({ text: 'Cambios guardados.' })).catch(fail) }
  const role = (u, r) => db.setRole(u.id, r).then(db.listUsers).then(setUsers).catch(fail)
  return (
    <Page title="Configuración" sub="Tu cuenta y tu consumo">
      <div className="grid gap-5 md:grid-cols-2 items-start">
        <Card title="Perfil">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field label="Nombre" value={name} onChange={e => setName(e.target.value)} maxLength={80} />
            <Field label="Correo" value={profile?.email ?? ''} readOnly />
            <div className="flex gap-3 flex-wrap"><Btn primary type="submit" disabled={!profile}>Guardar cambios</Btn><Btn onClick={() => supabase.auth.signOut()}>Cerrar sesión</Btn></div>
          </form>
          <Note error={note.error}>{note.text}</Note>
        </Card>
        <Card title="Consumo">
          <div className="text-[13px] text-mut">Caracteres generados este mes</div>
          <div className="text-[28px] font-bold">{used ? used.chars.toLocaleString('es') : '—'}</div>
          <div className="text-[13px] text-mut">Espacio usado por tus audios</div>
          <div className="text-[28px] font-bold">{used ? `${(used.bytes / 1048576).toFixed(1)} MB` : '—'}</div>
          <div className="text-[13px] text-mut">{used ? `${used.count} ${used.count === 1 ? 'audio guardado' : 'audios guardados'}` : ''}</div>
        </Card>
        {profile?.role === 'admin' && <Card title="Administración de usuarios" className="md:col-span-2">
          {users.map(u => <div key={u.id} className="flex items-center justify-between gap-3 text-sm flex-wrap">
            <span className="min-w-0 truncate">{u.name || u.email} <span className="text-mut">{u.name && u.email}</span></span>
            <select aria-label={`Rol de ${u.email}`} value={u.role} disabled={u.id === userId} onChange={e => role(u, e.target.value)} className="h-10 rounded-lg border border-line bg-panel px-3"><option value="usuario">Usuario</option><option value="admin">Administrador</option></select>
          </div>)}
        </Card>}
      </div>
    </Page>
  )
}
