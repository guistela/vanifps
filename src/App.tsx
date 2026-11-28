import { lazy, Suspense, useEffect, useState } from 'react'
import CacadaGame from './jogo/CacadaGame'
import PaginaInicial from './inicio/PaginaInicial'
import { carregarMidia } from './midia/repositorio'
import { MIDIA_VAZIA, type Midia } from './midia/tipos'
import { carregarMonstros, type ConfigsMonstros } from './midia/monstros'
import { midiaDemo, modoDemo, monstrosDemo } from './demo'
import { EFEITOS_PADRAO, carregarEfeitos, type ConfigEfeitos } from './midia/efeitos'

// Config fora do bundle inicial: quem só joga não baixa Auth nem a tela.
const ConfigTela = lazy(() => import('./config/ConfigTela'))

type Rota = 'inicio' | 'jogo' | 'config'
const rotaAtual = (): Rota =>
  location.hash.startsWith('#/config') ? 'config' : location.hash.startsWith('#/jogar') ? 'jogo' : 'inicio'

export default function App() {
  const [rota, setRota] = useState(rotaAtual)
  // Entrada aberta por dentro do app ganha marca no history.state: voltar vira history.back().
  // Link direto (sem marca) troca a entrada pelo início, sem sair do app.
  const ir = (hash: string) => { history.pushState({ vanifps: true }, '', hash); setRota(rotaAtual()) }
  const voltar = () => {
    if ((history.state as { vanifps?: boolean } | null)?.vanifps) history.back()
    else { history.replaceState(null, '', '#/'); setRota(rotaAtual()) }
  }
  const [midia, setMidia] = useState<Midia>(() => (modoDemo ? midiaDemo() : MIDIA_VAZIA))
  const [monstros, setMonstros] = useState<ConfigsMonstros>(() => (modoDemo ? monstrosDemo() : {}))
  const [efeitos, setEfeitos] = useState<ConfigEfeitos>(EFEITOS_PADRAO)

  useEffect(() => {
    const mudou = () => setRota(rotaAtual())
    window.addEventListener('hashchange', mudou)
    window.addEventListener('popstate', mudou)
    return () => { window.removeEventListener('hashchange', mudou); window.removeEventListener('popstate', mudou) }
  }, [])

  useEffect(() => {
    if (modoDemo) return
    let ativo = true
    void carregarMidia().then(m => { if (ativo) setMidia(m) })
    void carregarMonstros().then(m => { if (ativo) setMonstros(m) })
    void carregarEfeitos().then(f => { if (ativo) setEfeitos(f) })
    return () => { ativo = false }
  }, [])

  if (rota === 'config') {
    return (
      <Suspense fallback={null}>
        <ConfigTela onVoltar={mudou => {
          if (mudou && !modoDemo) {
            void carregarMidia().then(setMidia)
            void carregarMonstros().then(setMonstros)
            void carregarEfeitos().then(setEfeitos)
          }
          voltar()
        }} />
      </Suspense>
    )
  }
  if (rota === 'jogo') {
    return <CacadaGame midia={midia} monstros={monstros} efeitos={efeitos} onConfig={() => ir('#/config')} onInicio={voltar} />
  }
  return <PaginaInicial onJogar={() => ir('#/jogar')} onConfig={() => ir('#/config')} />
}
