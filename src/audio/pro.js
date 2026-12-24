/* limpieza con IA (DeepFilterNet3, trabaja a 48 kHz) */
import { decode, toWav, concat } from './dsp'

let loading = null
const load = () => loading ||= (async () => {
  const { DeepFilter } = await import(/* @vite-ignore */ new URL('df.js', document.baseURI).href)
  const res = await fetch(new URL('df.bin', document.baseURI))
  if (!res.ok) throw new Error('modelo')
  let bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes[0] === 31 && bytes[1] === 139) bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  await DeepFilter.create({ wasmUrl: new Response(bytes, { headers: { 'content-type': 'application/wasm' } }), attenuationLimit: 40 })
  return DeepFilter
})().catch(e => { loading = null; throw e })

export async function cleanAI(x, progress) {
  const DeepFilter = await load(), df = await DeepFilter.create({ attenuationLimit: 40 })
  const at48 = await decode(toWav(x), 48000), N = df.frameLength, DELAY = 1440
  const out = new Float32Array(at48.length + DELAY + N), frame = new Float32Array(N)
  for (let p = 0, k = 0; p + N <= out.length; p += N, k++) {
    frame.fill(0); if (p < at48.length) frame.set(at48.subarray(p, p + N))
    out.set(df.process(frame), p)
    if (k % 50 === 0) { progress(Math.min(99, Math.round(p / out.length * 100))); await new Promise(r => setTimeout(r)) }
  }
  df.destroy()
  const back = await decode(toWav(out.slice(DELAY, DELAY + at48.length), 48000))
  return concat([back.subarray(0, x.length), new Float32Array(Math.max(0, x.length - back.length))])
}
