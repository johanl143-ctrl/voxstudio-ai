// Proveedor de voz. Para cambiar de motor, crea otro archivo con estas mismas funciones.
const API = 'https://api.cartesia.ai'
const headers = (key: string) => ({ Authorization: `Bearer ${key}`, 'Cartesia-Version': '2026-08-14' })

export class ProviderError extends Error { constructor(public status: number, detail: string) { super(detail) } }

export async function voices(key: string) {
  const all = []
  let after = ''
  for (let page = 0; page < 20; page++) {
    const r = await fetch(`${API}/voices?limit=100${after ? `&starting_after=${after}` : ''}`, { headers: headers(key) })
    if (!r.ok) throw new ProviderError(r.status, await r.text())
    const j = await r.json()
    const list = Array.isArray(j) ? j : j.data
    all.push(...list)
    if (!j.has_more || !list.length) break
    after = list[list.length - 1].id
  }
  // deno-lint-ignore no-explicit-any
  return all.map(shape)
}
// deno-lint-ignore no-explicit-any
const shape = (v: any) => ({ id: v.id, name: v.name, description: v.description ?? '', language: v.language, gender: v.gender ?? null, locales: (v.locales ?? []).map((l: any) => l.locale), owned: Boolean(v.is_owner) })

export async function voice(key: string, id: string) {
  const r = await fetch(`${API}/voices/${encodeURIComponent(id)}?expand[]=preview_file_url`, { headers: headers(key) })
  if (!r.ok) throw new ProviderError(r.status, await r.text())
  const v = await r.json()
  return { ...shape(v), preview: v.preview_file_url as string | null }
}

export async function preview(key: string, url: string) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.cartesia.ai')) throw new ProviderError(502, `dirección de muestra no válida: ${u.hostname}`)
  const r = await fetch(url, { headers: headers(key) })
  if (!r.ok) throw new ProviderError(r.status, await r.text())
  return await r.arrayBuffer()
}

export async function clone(key: string, o: { clip: Blob; name: string; description: string; language: string }) {
  const form = new FormData()
  form.set('clip', o.clip, 'muestra.wav')
  form.set('name', o.name)
  form.set('description', o.description)
  form.set('language', o.language)
  form.set('access', 'private')
  const r = await fetch(`${API}/voices/clone`, { method: 'POST', headers: headers(key), body: form })
  if (!r.ok) throw new ProviderError(r.status, await r.text())
  return (await r.json()).id as string
}

export async function remove(key: string, id: string) {
  const r = await fetch(`${API}/voices/${encodeURIComponent(id)}`, { method: 'DELETE', headers: headers(key) })
  if (!r.ok && r.status !== 404) throw new ProviderError(r.status, await r.text())
}

export async function speak(key: string, o: { text: string; voice: string; language?: string; locale?: string; emotion?: string; speed: number }) {
  const r = await fetch(`${API}/tts/bytes`, {
    method: 'POST',
    headers: { ...headers(key), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_id: 'sonic-3.5', transcript: o.text, voice: { id: o.voice },
      ...(o.locale ? { locale: o.locale } : o.language ? { language: o.language } : {}),
      generation_config: { speed: o.speed, ...(o.emotion ? { emotion: o.emotion } : {}) },
      output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 },
    }),
  })
  if (!r.ok) throw new ProviderError(r.status, await r.text())
  return await r.arrayBuffer()
}
