import { lazy, Suspense, useEffect, useState } from 'react'
import CacadaGame from './jogo/CacadaGame'
import { carregarMidia } from './midia/repositorio'
import { MIDIA_VAZIA, type Midia } from './midia/tipos'
import { carregarMonstros, type ConfigsMonstros } from './midia/monstros'
import { midiaDemo, modoDemo, monstrosDemo } from './demo'

// Config fora do bundle inicial: quem só joga não baixa Auth nem a tela.
const ConfigTela = lazy(() => import('./config/ConfigTela'))

const rotaAtual = () => (location.hash.startsWith('#/config') ? 'config' : 'jogo')

export default function App() {
  const [rota, setRota] = useState(rotaAtual)
  const [midia, setMidia] = useState<Midia>(() => (modoDemo ? midiaDemo() : MIDIA_VAZIA))
  const [monstros, setMonstros] = useState<ConfigsMonstros>(() => (modoDemo ? monstrosDemo() : {}))

  useEffect(() => {
    const mudou = () => setRota(rotaAtual())
    window.addEventListener('hashchange', mudou)
    return () => window.removeEventListener('hashchange', mudou)
  }, [])

  useEffect(() => {
    if (modoDemo) return
    let ativo = true
    void carregarMidia().then(m => { if (ativo) setMidia(m) })
    void carregarMonstros().then(m => { if (ativo) setMonstros(m) })
    return () => { ativo = false }
  }, [])

  if (rota === 'config') {
    return (
      <Suspense fallback={null}>
        <ConfigTela onVoltar={mudou => {
          if (mudou && !modoDemo) {
            void carregarMidia().then(setMidia)
            void carregarMonstros().then(setMonstros)
          }
          location.hash = ''
        }} />
      </Suspense>
    )
  }
  return <CacadaGame midia={midia} monstros={monstros} onConfig={() => { location.hash = '#/config' }} />
}
