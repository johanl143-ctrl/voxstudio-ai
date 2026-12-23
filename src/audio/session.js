/* la edición se guarda sola en este navegador */
const db = () => new Promise((ok, no) => { const r = indexedDB.open('voxstudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('editor'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('editor', mode), r = fn(t.objectStore('editor')); t.oncomplete = () => { d.close(); ok(r.result) }; t.onerror = t.onabort = () => { d.close(); no(t.error) } }) }
export const loadSession = id => run('readonly', s => s.get(id))
export const saveSession = (id, data) => run('readwrite', s => s.put(data, id))
