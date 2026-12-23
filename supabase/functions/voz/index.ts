import { createClient } from 'npm:@supabase/supabase-js@2'
import * as provider from './cartesia.ts'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: { user } } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ', ''))
  if (!user) return json({ error: 'Inicia sesión de nuevo.' }, 401)
  const key = Deno.env.get('CARTESIA_API_KEY')
  if (!key) return json({ error: 'Falta configurar la clave de Cartesia en el servidor.' }, 503)
  const limit = Number(Deno.env.get('TTS_MONTHLY_LIMIT') ?? 20000)

  let usageId: number | null = null
  try {
    const body = await req.json()
    const audioResponse = (data: ArrayBuffer) => new Response(data, { headers: { ...cors, 'Content-Type': 'application/octet-stream' } })
    const mine = async () => {
      const { data, error } = await admin.from('voice_models').select('*').eq('user_id', user.id)
      if (error) throw error
      return data
    }
    // Las voces propias de la cuenta de Cartesia son clones: cada usuario solo ve y usa los suyos.
    const allowed = async (id: string) => {
      const v = await provider.voice(key, id)
      return !v.owned || (await mine()).some((m) => m.provider_voice_id === id) ? v : null
    }

    if (body.action === 'voices') {
      const [list, own] = await Promise.all([provider.voices(key), mine()])
      const byId = new Map(own.map((m) => [m.provider_voice_id, m]))
      const voices = list.filter((v) => !v.owned || byId.has(v.id)).map((v) => byId.has(v.id) ? { ...v, name: byId.get(v.id).name, description: byId.get(v.id).description, cloned: true } : v)
      return json({ voices })
    }
    if (body.action === 'preview') {
      const v = await allowed(String(body.voice))
      if (!v?.preview) return json({ error: 'Esta voz no tiene muestra. Pruébala en Generar voz.' }, 404)
      return audioResponse(await provider.preview(key, v.preview))
    }
    if (body.action === 'clone') {
      const name = String(body.name ?? '').trim(), description = String(body.description ?? '').trim(), language = String(body.language ?? '')
      if (body.consent !== true) return json({ error: 'Debes confirmar la autorización.' }, 400)
      if (!name || name.length > 60 || description.length > 200 || !/^[a-z]{2}$/.test(language)) return json({ error: 'Revisa el nombre, la descripción y el idioma.' }, 400)
      if (typeof body.clip !== 'string' || body.clip.length > 4_000_000) return json({ error: 'La muestra no es válida o es muy grande.' }, 400)
      if ((await mine()).length >= Number(Deno.env.get('VOICE_LIMIT') ?? 5)) return json({ error: 'Llegaste al máximo de modelos. Elimina uno.' }, 429)
      const clip = new Blob([Uint8Array.from(atob(body.clip), (c) => c.charCodeAt(0))], { type: 'audio/wav' })
      const id = await provider.clone(key, { clip, name, description, language })
      const { error } = await admin.from('voice_models').insert({ user_id: user.id, provider_voice_id: id, name, description, language, consent_text: 'Confirmo que es mi voz o que tengo permiso escrito de su dueño para clonarla.' })
      if (error) { await provider.remove(key, id); throw error }
      return json({ id })
    }
    if (body.action === 'delete') {
      const model = (await mine()).find((m) => m.provider_voice_id === body.voice)
      if (!model) return json({ error: 'No encontramos ese modelo.' }, 404)
      await provider.remove(key, model.provider_voice_id)
      const { error } = await admin.from('voice_models').delete().eq('id', model.id)
      if (error) throw error
      return json({ ok: true })
    }
    if (body.action !== 'generate') return json({ error: 'Acción no válida.' }, 400)
    const text = String(body.text ?? '').trim()
    const speed = Number(body.speed ?? 1)
    if (!text || text.length > 5000) return json({ error: 'El texto debe tener entre 1 y 5000 caracteres.' }, 400)
    if (typeof body.voice !== 'string' || !body.voice || !(speed >= 0.6 && speed <= 1.5)) return json({ error: 'Revisa la voz y la velocidad.' }, 400)

    if (!(await allowed(body.voice))) return json({ error: 'No tienes permiso para usar esa voz.' }, 403)

    const { data, error } = await admin.rpc('reserve_tts', { p_user: user.id, p_chars: text.length, p_limit: limit })
    if (error) throw error
    if (data === null) return json({ error: 'Llegaste a tu límite de caracteres de este mes.' }, 429)
    usageId = data
    const audio = await provider.speak(key, { text, speed, voice: body.voice, language: body.language || undefined, locale: body.locale || undefined, emotion: body.emotion || undefined })
    return audioResponse(audio)
  } catch (e) {
    if (usageId !== null) await admin.from('tts_usage').delete().eq('id', usageId)
    console.error(e)
    const status = e instanceof provider.ProviderError ? e.status : 0
    const message = status === 401 || status === 403 ? 'Cartesia rechazó la clave.' : status === 402 || status === 429 ? 'Se agotaron los créditos o hay demasiadas peticiones en Cartesia.' : 'No se pudo completar. Inténtalo de nuevo.'
    return json({ error: message }, 502)
  }
})
