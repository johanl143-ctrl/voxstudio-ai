import { useState } from 'react'
const P = {
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', gen: 'M4 6h16M4 11h10M4 16h7M17 14v6M20 12v10M14 16v2',
  clone: 'M13 8a4 4 0 11-8 0 4 4 0 018 0zM2 21a7 7 0 0114 0M17 5a5 5 0 010 7M20 3a9 9 0 010 11',
  mic: 'M9 6a3 3 0 016 0v5a3 3 0 01-6 0zM5 11a7 7 0 0014 0M12 18v3', edit: 'M3 6h18M3 12h18M3 18h18M8 4v4M15 10v4M10 16v4',
  mod: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 104 0 2 2 0 10-4 0M6 17a2 2 0 104 0 2 2 0 10-4 0',
  lib: 'M4 4v16M9 4v16M14 5l5 15', proj: 'M3 6h6l2 2h10v11H3z', cfg: 'M9 12a3 3 0 106 0 3 3 0 10-6 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  play: 'M7 4l13 8-13 8z', pause: 'M9 5v14M15 5v14', up: 'M12 16V4M7 9l5-5 5 5M4 20h16', down: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  stop: 'M6 6h12v12H6z', redo: 'M4 12a8 8 0 108-8H6M9 1L6 4l3 3', save: 'M5 3h11l3 3v15H5zM8 3v5h7M8 21v-7h8v7',
  star: 'M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z', search: 'M20 20l-4-4M4 11a7 7 0 1014 0 7 7 0 10-14 0',
  cut: 'M3 6a3 3 0 106 0 3 3 0 10-6 0M3 18a3 3 0 106 0 3 3 0 10-6 0M8 8l12 10M8 16L20 6',
  del: 'M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3', plus: 'M12 5v14M5 12h14'
}
export const Icon = ({ n, s = 18 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill={n === 'play' ? 'currentColor' : 'none'} data-icon={n} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
export const Btn = ({ icon, primary, children, className = '', ...p }) => <button type="button" {...p} className={`h-10 px-4 rounded-lg border text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap ${primary ? 'bg-v border-v text-white' : 'bg-card border-line'} ${className}`}>{icon && <Icon n={icon} s={16} />}{children}</button>
export const IconBtn = ({ icon, label, primary, ...p }) => <button type="button" aria-label={label} title={label} {...p} className={`shrink-0 w-10 h-10 border flex items-center justify-center ${primary ? 'rounded-full bg-v border-v text-white' : 'rounded-lg bg-card border-line'}`}><Icon n={icon} s={16} /></button>
export const Card = ({ title, children, className = '' }) => <section className={`bg-card border border-line rounded-xl p-5 flex flex-col gap-4 min-w-0 ${className}`}>{title && <h2 className="text-sm font-semibold">{title}</h2>}{children}</section>
export const Field = ({ label, ...p }) => <label className="flex flex-col gap-1.5 text-xs text-mut">{label}<input {...p} className="h-10 rounded-lg border border-line bg-panel text-txt px-3 text-sm" /></label>
export const Page = ({ title, sub, children }) => <><header><h1 className="text-2xl font-bold">{title}</h1><p className="text-sm text-mut mt-1.5">{sub}</p></header>{children}</>
export const Logo = () => <div className="flex items-center gap-2.5 font-bold text-[15px] tracking-wide"><span className="w-8 h-8 rounded-lg bg-v flex items-center justify-center gap-0.5">{[7, 16, 10, 13].map((h, i) => <i key={i} className="w-0.5 bg-white rounded" style={{ height: h }} />)}</span>VOXSTUDIO AI</div>
export const Note = ({ error, children }) => children ? <p role="status" className={`text-sm ${error ? 'text-[#FF8FA3]' : 'text-mut'}`}>{children}</p> : null
/* botón de borrar con confirmación */
export function Delete({ label, onConfirm }) {
  const [ask, setAsk] = useState(false)
  return ask ? <Btn className="text-[#FF8FA3]" onBlur={() => setAsk(false)} autoFocus onClick={() => { setAsk(false); onConfirm() }}>Borrar</Btn> : <IconBtn icon="del" label={label} onClick={() => setAsk(true)} />
}
