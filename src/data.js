/* Todo el acceso a datos está aquí */
import { supabase, check } from './supabase'

export const listProjects = async () => check(await supabase.from('projects').select('*, audios(count)').order('updated_at', { ascending: false }))
export const createProject = async (name) => check(await supabase.from('projects').insert({ name }).select().single())
export const renameProject = async (id, name) => check(await supabase.from('projects').update({ name, updated_at: new Date().toISOString() }).eq('id', id))
export const listAudios = async (projectId) => {
  let q = supabase.from('audios').select('*').order('created_at', { ascending: false }).limit(100)
  if (projectId) q = q.eq('project_id', projectId)
  return check(await q)
}
export const audioBlob = async (path) => check(await supabase.storage.from('audios').download(path))

export async function uploadAudio(userId, projectId, file, meta = {}) {
  if (!file.type.startsWith('audio/') && !['video/webm', 'video/mp4'].includes(file.type)) throw new Error(`"${file.name}" no es un audio.`)
  if (file.size > 50 * 1024 * 1024) throw new Error(`"${file.name}" pesa más de 50 MB.`)
  const ext = (file.name.split('.').pop() || 'audio').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)
  const path = `${userId}/${crypto.randomUUID()}.${ext}`
  check(await supabase.storage.from('audios').upload(path, file, { contentType: file.type }))
  const { error } = await supabase.from('audios').insert({ project_id: projectId, path, size_bytes: file.size, name: (meta.name || file.name.replace(/\.[^.]+$/, '')).slice(0, 80) || 'Audio', duration_seconds: meta.duration || null })
  if (error) { await supabase.storage.from('audios').remove([path]); throw error }
}
export async function deleteAudio(a) {
  check(await supabase.storage.from('audios').remove([a.path]))
  check(await supabase.from('audios').delete().eq('id', a.id))
}
export async function deleteProject(id) {
  const all = check(await supabase.from('audios').select('path').eq('project_id', id))
  if (all.length) check(await supabase.storage.from('audios').remove(all.map(a => a.path)))
  check(await supabase.from('projects').delete().eq('id', id))
}
export const getProfile = async (id) => check(await supabase.from('profiles').select('*').eq('id', id).single())
export const saveName = async (id, name) => check(await supabase.from('profiles').update({ name }).eq('id', id))
export const listUsers = async () => check(await supabase.from('profiles').select('*').order('created_at'))
export const setRole = async (id, role) => check(await supabase.from('profiles').update({ role }).eq('id', id))
export const usage = async () => {
  const rows = check(await supabase.from('audios').select('size_bytes'))
  const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0)
  const tts = check(await supabase.from('tts_usage').select('chars').gte('created_at', month.toISOString()))
  return { chars: tts.reduce((t, r) => t + r.chars, 0), count: rows.length, bytes: rows.reduce((t, r) => t + Number(r.size_bytes), 0) }
}
export const listFavorites = async () => check(await supabase.from('favorites').select('voice_id')).map(r => r.voice_id)
export const setFavorite = async (voice_id, on) => check(on ? await supabase.from('favorites').insert({ voice_id }) : await supabase.from('favorites').delete().eq('voice_id', voice_id))
export const listModels = async () => check(await supabase.from('voice_models').select('*').order('consent_at', { ascending: false }))
export function save(blob, filename) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
