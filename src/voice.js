import { supabase } from './supabase'
import { Mp3Encoder } from '@breezystack/lamejs'

async function call(body) {
  const { data, error } = await supabase.functions.invoke('voz', { body })
  if (error) {
    const detail = await error.context?.json?.().catch(() => null)
    throw new Error(detail?.error || 'No se pudo conectar con el servidor de voz.')
  }
  return data
}
export const loadVoices = async () => (await call({ action: 'voices' })).voices
export const generate = async (options) => new Blob([await call({ action: 'generate', ...options })], { type: 'audio/wav' })

export const preview = async (voice) => new Blob([await call({ action: 'preview', voice })], { type: 'audio/wav' })
export const deleteVoice = (voice) => call({ action: 'delete', voice })
export async function cloneVoice({ file, ...rest }) {
  /* la muestra se convierte a WAV mono de 15 segundos como máximo */
  const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer())
  if (buf.duration < 3) throw new Error('La muestra debe durar al menos 3 segundos.')
  const x = buf.getChannelData(0).subarray(0, 44100 * 15), v = new DataView(new ArrayBuffer(44 + x.length * 2))
  const text = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  text(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, x.length * 2, true)
  x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true))
  const clip = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(new Blob([v.buffer])) })
  return call({ action: 'clone', clip, consent: true, ...rest })
}
export async function toMp3(wav) {
  const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await wav.arrayBuffer())
  const x = buf.getChannelData(0), pcm = new Int16Array(x.length)
  for (let i = 0; i < x.length; i++) pcm[i] = Math.max(-1, Math.min(1, x[i])) * 32767
  const enc = new Mp3Encoder(1, 44100, 192), parts = []
  for (let i = 0; i < pcm.length; i += 1152) parts.push(enc.encodeBuffer(pcm.subarray(i, i + 1152)))
  parts.push(enc.flush())
  return new Blob(parts, { type: 'audio/mpeg' })
}
