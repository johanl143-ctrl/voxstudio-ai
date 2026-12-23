import { useEffect, useState } from 'react'
import { listAudios } from '../data'
import AudioRow from '../AudioRow'
import { Card, Icon, Note, Page } from '../ui'

const tiles = [['generar', 'gen', 'Generar voz', 'Convierte texto en audio'], ['clonar', 'clone', 'Clonar voz', 'Crea tu modelo de voz'], ['grabar', 'mic', 'Grabar audio', 'Graba desde el micrófono'], ['editor', 'edit', 'Editor de audio', 'Corta, mezcla y exporta']]

export default function Home() {
  const [audios, setAudios] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { listAudios().then(a => setAudios(a.slice(0, 5))).catch(() => setError('No se pudo cargar la actividad.')) }, [])
  return (
    <Page title="Inicio" sub="Tu estudio de voz">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map(([to, icon, t, d]) => <a key={to} href={'#' + to} className="bg-card border border-line rounded-xl p-5 flex flex-col gap-2.5"><span className="text-c"><Icon n={icon} s={24} /></span><span className="font-semibold">{t}</span><span className="text-[13px] text-mut">{d}</span></a>)}
      </div>
      <Card title="Actividad reciente">
        {audios?.map(a => <AudioRow key={a.id} audio={a} onError={setError} />)}
        {audios?.length === 0 && <Note>Todavía no tienes audios. Impórtalos en Mis proyectos.</Note>}
        <Note error>{error}</Note>
      </Card>
    </Page>
  )
}
