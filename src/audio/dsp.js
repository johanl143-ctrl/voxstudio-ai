/* procesamiento de audio en el navegador (mono, 44100 Hz) */
export const RATE = 44100

export async function decode(blob, rate = RATE) {
  const b = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await blob.arrayBuffer())
  const x = new Float32Array(b.length)
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / b.numberOfChannels }
  return x
}
export function toWav(x, rate = RATE) {
  const v = new DataView(new ArrayBuffer(44 + x.length * 2)), text = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  text(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, x.length * 2, true)
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true)
  return new Blob([v.buffer], { type: 'audio/wav' })
}
/* cambia la duración sin cambiar el tono (factor > 1 = más largo) */
export function stretch(x, f) {
  if (f === 1) return x
  const W = 1764, H = W / 2, S = 441, n = Math.round(x.length * f), y = new Float32Array(n + W)
  let from = 0
  for (let out = 0, k = 0; out < n; out += H, k++) {
    const ideal = Math.round(out / f)
    let best = ideal, score = -Infinity
    if (k) for (let d = -S; d <= S; d += 4) {
      const c = ideal + d
      if (c < 0 || c + H > x.length) continue
      let t = 0, e = 1e-9
      for (let i = 0; i < H; i += 4) { const v = x[c + i]; t += v * (x[from + i] || 0); e += v * v }
      if (t / Math.sqrt(e) > score) { score = t / Math.sqrt(e); best = c }
    }
    for (let i = 0; i < W; i++) y[out + i] += (x[best + i] || 0) * (k === 0 && i < H ? 1 : 0.5 - 0.5 * Math.cos(2 * Math.PI * i / W))
    from = best + H
  }
  return y.slice(0, n)
}
export function pitch(x, ratio) {
  if (ratio === 1) return x
  const y = stretch(x, ratio), out = new Float32Array(x.length)
  for (let i = 0; i < out.length; i++) { const q = i * ratio, j = Math.floor(q), r = q - j; out[i] = (y[j] || 0) * (1 - r) + (y[j + 1] || 0) * r }
  return out
}
async function render(x, filters, ratio) {
  const ctx = new OfflineAudioContext(1, x.length, RATE), buf = ctx.createBuffer(1, x.length, RATE)
  buf.copyToChannel(x, 0)
  const src = ctx.createBufferSource(); src.buffer = buf
  let node = src
  for (const [type, freq, gain = 0] of filters) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.gain.value = gain; node.connect(b); node = b }
  if (ratio) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -24; c.ratio.value = ratio; node.connect(c); node = c }
  node.connect(ctx.destination); src.start()
  return (await ctx.startRendering()).getChannelData(0).slice()
}
export function normalize(x, peak = 0.89) {
  let m = 0
  for (const v of x) if (Math.abs(v) > m) m = Math.abs(v)
  return m ? x.map(v => v * peak / m) : x
}
export const clarity = async x => normalize(await render(x, [['highpass', 80], ['peaking', 300, -3], ['peaking', 3200, 4], ['highshelf', 9000, 2]], 3))

export async function effect(x, style) {
  if (style === 'Podcast') x = await render(x, [['lowshelf', 180, 4], ['peaking', 400, -2], ['peaking', 3000, 3]], 4)
  else if (style === 'Radio') x = await render(x, [['highpass', 400], ['highpass', 400], ['lowpass', 3200], ['lowpass', 3200]], 6)
  else if (style === 'Eco') { const d = Math.round(RATE * 0.22), y = new Float32Array(x.length + d * 4); y.set(x); for (let i = d; i < y.length; i++) y[i] += y[i - d] * 0.38; x = y }
  else if (style === 'Robot') { const d = 353, y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] * (0.25 + 0.75 * Math.sin(2 * Math.PI * 60 * i / RATE)) + (i >= d ? y[i - d] * 0.55 : 0); x = y }
  else return x
  return normalize(x)
}
/* recorta las pausas largas y deja una respiración corta */
export function removeSilence(x) {
  const W = 882, loud = []
  for (let i = 0; i < x.length; i += W) { let e = 0; for (let j = i; j < i + W && j < x.length; j++) e += x[j] * x[j]; loud.push(Math.sqrt(e / W)) }
  const limit = Math.max(0.006, [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] * 0.08)
  const keep = loud.map(v => v > limit), parts = []
  for (let i = 0; i < keep.length;) {
    let j = i
    while (j < keep.length && keep[j] === keep[i]) j++
    if (keep[i] || j - i <= 20) parts.push(x.subarray(i * W, j * W))
    else parts.push(x.subarray(i * W, (i + 4) * W), x.subarray((j - 4) * W, j * W))
    i = j
  }
  return concat(parts)
}
export function concat(parts) {
  const out = new Float32Array(parts.reduce((t, p) => t + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
/* reducción de ruido con una red neuronal (RNNoise, trabaja a 48 kHz) */
let rnn = null
export async function denoise(x) {
  rnn ||= (async () => { const make = (await import('@jitsi/rnnoise-wasm')).createRNNWasmModuleSync, m = make(); await m.ready; return m })().catch(e => { rnn = null; throw e })
  const m = await rnn, at48 = await decode(toWav(x), 48000), N = 480
  const state = m._rnnoise_create(0), ptr = m._malloc(N * 4), out = new Float32Array(at48.length + N)
  for (let p = 0; p < out.length; p += N) {
    const h = ptr >> 2
    for (let i = 0; i < N; i++) m.HEAPF32[h + i] = (at48[p + i] || 0) * 32768
    m._rnnoise_process_frame(state, ptr, ptr)
    for (let i = 0; i < N && p + i < out.length; i++) out[p + i] = m.HEAPF32[h + i] / 32768
    if (p % (N * 200) === 0) await new Promise(r => setTimeout(r))
  }
  m._free(ptr); m._rnnoise_destroy(state)
  const back = await decode(toWav(out.slice(N, N + at48.length), 48000))
  const fit = new Float32Array(x.length); fit.set(back.subarray(0, x.length))
  return fit
}
/* volumen parejo y potente, sin saturar */
export async function level(x) {
  const y = await render(x, [], 4)
  let sum = 0, n = 0
  for (const v of y) if (Math.abs(v) > 0.01) { sum += v * v; n++ }
  if (!n) return y
  const g = Math.min(0.17 / Math.sqrt(sum / n), 12)
  return y.map(v => { const s = v * g, a = Math.abs(s); return a > 0.8 ? Math.sign(s) * (0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)) : s })
}
export const studio = async x => normalize(await render(x, [['lowshelf', 160, 5], ['highshelf', 7000, 2]], 2.5))
