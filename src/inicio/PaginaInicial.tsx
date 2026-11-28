import { useState, type CSSProperties, type ReactNode } from 'react'
import { Settings } from 'lucide-react'
import { PedirNome, PendenteCard, RankingCard } from '../ranking/RankingUI'
import { lerNomeLocal } from '../ranking/nomeLocal'

const COR = {
  page: '#0a0a0a', surface: '#141414', line: '#2a2a2a', ink: '#ffffff', muted: '#aaaaaa',
  accent: '#38bdf8', vermelho: '#ef4444',
} as const

const botaoJogar: CSSProperties = {
  width: '100%', padding: '16px 20px', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 20, fontWeight: 900, letterSpacing: '0.06em', textTransform: 'uppercase',
  color: '#fff', background: COR.vermelho, border: `1px solid ${COR.vermelho}`,
  boxShadow: `0 8px 28px ${COR.vermelho}40`,
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div style={{ background: COR.surface, border: `1px solid ${COR.line}`, borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: COR.accent, marginBottom: 8 }}>{titulo}</div>
      <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontSize: 13, lineHeight: 1.45, color: '#dddddd' }}>
        {children}
      </ul>
    </div>
  )
}

export default function PaginaInicial({ onJogar, onConfig }: { onJogar: () => void; onConfig: () => void }) {
  const [nome, setNome] = useState(lerNomeLocal)
  const [trocando, setTrocando] = useState(false)
  const ola = nome && (
    <div style={{ textAlign: 'center', fontSize: 14, color: COR.muted }}>
      Olá, <b style={{ color: COR.ink }}>{nome}</b> ·{' '}
      <button type="button" onClick={() => setTrocando(true)} style={{ background: 'none', border: 'none', padding: 0, color: COR.accent, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>trocar</button>
    </div>
  )
  return (
    <div style={{
      minHeight: '100%', background: COR.page, color: COR.ink, overflowX: 'hidden',
      fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
    }}>
      <main style={{ width: '100%', maxWidth: 720, margin: '0 auto', padding: '20px 16px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <header style={{ position: 'relative', textAlign: 'center', paddingTop: 12 }}>
          <button
            type="button"
            aria-label="Configurar"
            onClick={onConfig}
            style={{ position: 'absolute', top: -8, right: -4, padding: 6, background: 'none', border: 'none', color: COR.muted, opacity: 0.5, cursor: 'pointer', display: 'flex' }}
          >
            <Settings size={18} />
          </button>
          <h1 style={{
            margin: 0, fontSize: 'clamp(44px, 14vw, 72px)', fontWeight: 900, letterSpacing: '0.04em', lineHeight: 1,
            textShadow: `3px 3px 0 ${COR.vermelho}`,
          }}>
            VANIFPS
          </h1>
          <p style={{ margin: '12px 0 0', fontSize: 15, color: COR.muted, lineHeight: 1.4 }}>
            Tiro em primeira pessoa na granja. Sobreviva às ondas e suba no ranking.
          </p>
        </header>

        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" onClick={onJogar} style={botaoJogar}>🎯 Jogar</button>
          {ola}
        </div>

        <section aria-labelledby="como-jogar">
          <h2 id="como-jogar" style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 800 }}>Como jogar</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
            <Bloco titulo="🖱️ No PC">
              <li>Clique na tela para mirar com o mouse.</li>
              <li>WASD anda.</li>
              <li>Botão esquerdo atira.</li>
              <li>Rodinha ou 1 a 5 trocam a arma.</li>
              <li>Esc pausa.</li>
              <li>Use o botão de tela cheia.</li>
              <li>G ou botão direito: arranca-olho.</li>
            </Bloco>
            <Bloco titulo="📱 No celular">
              <li>Deite o celular.</li>
              <li>Polegar esquerdo move.</li>
              <li>Polegar direito mira.</li>
              <li>Toque para atirar.</li>
              <li>Botão do olho: arranca-olho.</li>
            </Bloco>
          </div>
          <div style={{ marginTop: 10 }}>
            <Bloco titulo="🏆 Objetivo">
              <li>Cada andar tem 4 ondas e um chefe.</li>
              <li>Você tem 3 vidas. Ao cair, volta em 3 s.</li>
              <li>Arranca-olho: G ou botão direito no PC; botão do olho no celular. Recarrega a cada 25 s.</li>
              <li>Tiro na cabeça dá dano dobrado e mais pontos.</li>
              <li>Caixas dão armas e munição.</li>
              <li>Lança-escadas: atira escadinhas que derrubam o bicho.</li>
              <li>Coxinhas recuperam vida.</li>
              <li>Salve sua pontuação no ranking com seu nome.</li>
              <li>O primeiro aparelho que usar um nome fica dono dele.</li>
            </Bloco>
          </div>
        </section>

        <PendenteCard />

        <RankingCard destaque titulo="🌎 Ranking geral" />

        <button type="button" onClick={onJogar} style={botaoJogar}>🎯 Jogar</button>
      </main>
      {trocando && <PedirNome rotulo="Salvar" onFechar={() => setTrocando(false)} onConfirmar={n => { setNome(n); setTrocando(false) }} />}
    </div>
  )
}
