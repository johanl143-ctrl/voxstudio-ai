/* lista de voces compartida entre secciones */
import { loadVoices } from './voice'
let cache = null
export const getVoices = () => cache ||= loadVoices().catch(e => { cache = null; throw e })
export const resetVoices = () => { cache = null }
export const GENDERS = { feminine: 'Femenina', masculine: 'Masculina', gender_neutral: 'Neutra' }
const names = new Intl.DisplayNames(['es'], { type: 'language' })
export const label = code => { try { const t = names.of(code); return t[0].toUpperCase() + t.slice(1) } catch { return code } }
export const form = { text: '', gender: 'feminine', language: 'es', voice: '', locale: '', emotion: '', speed: 1 }
export const useVoice = v => { Object.assign(form, { voice: v.id, language: v.language, gender: v.gender ?? '', locale: '' }); location.hash = 'generar' }
