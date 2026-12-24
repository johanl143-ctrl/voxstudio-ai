import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Auth from './pages/Auth'
import Home from './pages/Home'
import Projects from './pages/Projects'
import Settings from './pages/Settings'
import Record from './pages/Record'
import Generate from './pages/Generate'
import Clone from './pages/Clone'
import Library from './pages/Library'
import Editor from './pages/Editor'
import Modifier from './pages/Modifier'
import Improve from './pages/Improve'
import { Icon, Logo } from './ui'

const NAV = [['inicio', 'home', 'Inicio'], ['generar', 'gen', 'Generar voz'], ['clonar', 'clone', 'Clonar voz'], ['grabar', 'mic', 'Grabar audio'], ['editor', 'edit', 'Editor de audio'], ['modificador', 'mod', 'Modificador de voz'], ['biblioteca', 'lib', 'Biblioteca de voces'], ['proyectos', 'proj', 'Mis proyectos'], ['config', 'cfg', 'Configuración']]

export default function App() {
  const [session, setSession] = useState(undefined)
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s))
    const change = () => setHash(location.hash)
    addEventListener('hashchange', change)
    return () => { data.subscription.unsubscribe(); removeEventListener('hashchange', change) }
  }, [])
  if (session === undefined) return null
  if (!session) return <Auth />
  const id = hash === '#mejorar' ? 'mejorar' : (NAV.find(n => '#' + n[0] === hash) || NAV[0])[0]
  const props = { userId: session.user.id, key: session.user.id }
  return (
    <div className="flex flex-col md:flex-row h-dvh">
      <nav className="order-2 md:order-1 md:w-60 shrink-0 bg-panel border-t md:border-t-0 md:border-r border-line flex md:flex-col gap-1 p-2 md:px-3.5 md:py-5 overflow-auto">
        <div className="hidden md:block px-1 pb-6"><Logo /></div>
        {NAV.map(([to, icon, label]) => <a key={to} href={'#' + to} aria-current={to === id ? 'page' : undefined}
          className={`shrink-0 flex flex-col md:flex-row items-center gap-1 md:gap-3 md:h-10 px-3 py-1 rounded-lg text-[11px] md:text-sm font-medium ${to === id ? 'bg-v/20 text-txt' : 'text-mut'}`}><Icon n={icon} />{label}</a>)}
      </nav>
      <main className="order-1 md:order-2 flex-1 min-w-0 overflow-y-auto p-4 md:px-8 md:py-7 flex flex-col gap-6">
        {id === 'inicio' && <Home {...props} />}
        {id === 'generar' && <Generate {...props} />}
        {id === 'grabar' && <Record {...props} />}
        {id === 'mejorar' && <Improve {...props} />}
        {id === 'clonar' && <Clone {...props} />}
        {id === 'biblioteca' && <Library {...props} />}
        {id === 'proyectos' && <Projects {...props} />}
        {id === 'config' && <Settings {...props} />}
        {id === 'editor' && <Editor {...props} />}
        {id === 'modificador' && <Modifier {...props} />}
      </main>
    </div>
  )
}
