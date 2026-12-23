import { useState } from 'react'
import { supabase } from '../supabase'
import { Btn, Card, Field, Logo, Note } from '../ui'

const messages = { 'Invalid login credentials': 'Correo o contraseña incorrectos.', 'Email not confirmed': 'Confirma tu correo antes de entrar.', 'User already registered': 'Ese correo ya tiene una cuenta.' }

export default function Auth() {
  const [signUp, setSignUp] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState(false)
  const set = k => e => setForm({ ...form, [k]: e.target.value })
  async function submit(e) {
    e.preventDefault(); setBusy(true); setNote({})
    const { name, email, password } = form
    const { data, error } = signUp
      ? await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } })
      : await supabase.auth.signInWithPassword({ email, password })
    if (error) setNote({ error: true, text: error.status === 429 ? 'Ya te enviamos un correo. Revisa tu bandeja y el spam, o espera un minuto.' : messages[error.message] || 'No se pudo completar. Revisa los datos e inténtalo de nuevo.' })
    else if (signUp && !data.session) setNote({ text: 'Revisa tu correo para confirmar la cuenta.' })
    setBusy(false)
  }
  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <Card className="w-full max-w-[380px] !p-8">
        <Logo />
        <h1 className="text-[22px] font-bold mt-2">{signUp ? 'Crea tu cuenta' : 'Inicia sesión'}</h1>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {signUp && <Field label="Nombre" value={form.name} onChange={set('name')} maxLength={80} required />}
          <Field label="Correo" type="email" value={form.email} onChange={set('email')} placeholder="tu@correo.com" required />
          <Field label="Contraseña" type="password" value={form.password} onChange={set('password')} placeholder="Tu contraseña" minLength={8} required />
          <Btn primary type="submit" disabled={busy}>{signUp ? 'Crear cuenta' : 'Entrar'}</Btn>
          <Btn onClick={() => { setSignUp(!signUp); setNote({}) }}>{signUp ? 'Ya tengo cuenta' : 'Crear cuenta'}</Btn>
        </form>
        <Note error={note.error}>{note.text}</Note>
      </Card>
    </div>
  )
}
