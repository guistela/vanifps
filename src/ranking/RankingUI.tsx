import { useEffect, useRef, useState } from 'react'
import type { NivelDificuldade } from '../jogo/cacadaLogica'
import { ranking } from './fonte'
import { chaveDoNome, limparNome, NOME_MAX } from './nome'
import { gravarNomeLocal, lerNomeLocal } from './nomeLocal'
import { descartarPendente, lerPendente, limparPendenteSeSalvo, type Pendente } from './pendente'
import { entradaParaSalvar, type DonoDoNome, type LinhaRanking } from './ranking'

const COR = { surface: '#141414', line: '#2a2a2a', ink: '#ffffff', muted: '#aaaaaa', ouro: '#ffd88a', erro: '#f87171' } as const
const MSG_COM_DONO = 'Esse nome já tem dono. Escolha outro.'

const lerNome = () => lerNomeLocal() ?? ''
const pts = (n: number) => `${n.toLocaleString('pt-BR')} pts`
const msgRecorde = (recorde: number) => `Seu recorde continua ${pts(recorde)}.`

/** Dica do dono do nome: consulta 400 ms depois da última tecla. */
function useDonoDoNome(nome: string, ativo = true): DonoDoNome | null {
  const chave = chaveDoNome(nome)
  const [dono, setDono] = useState<{ chave: string; dono: DonoDoNome } | null>(null)
  useEffect(() => {
    if (!ranking || !chave || !ativo) return
    const fonte = ranking
    let vivo = true
    const t = setTimeout(() => {
      fonte.donoDoNome(chave).then(d => { if (vivo) setDono({ chave, dono: d }) }, () => { /* dica é opcional */ })
    }, 400)
    return () => { vivo = false; clearTimeout(t) }
  }, [chave, ativo])
  return dono && dono.chave === chave ? dono.dono : null
}

type Carga = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'ok'; linhas: LinhaRanking[] }

/** `destaque`: versão maior da página inicial. */
export function RankingCard({ destaque = false, titulo = '🌎 RANKING' }: { destaque?: boolean; titulo?: string } = {}) {
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' })
  useEffect(() => {
    if (!ranking) return
    let ativo = true
    ranking.top().then(
      linhas => { if (ativo) setCarga({ tipo: 'ok', linhas }) },
      err => { console.error('Falha ao ler o ranking:', err); if (ativo) setCarga({ tipo: 'erro' }) },
    )
    return () => { ativo = false }
  }, [])

  if (!ranking) return <div style={{ fontSize: 12, color: COR.muted }}>Ranking indisponível.</div>
  return (
    <section aria-label="Ranking" style={{
      background: COR.surface, borderRadius: destaque ? 16 : 12, padding: destaque ? 18 : 14,
      border: `1px solid ${destaque ? `${COR.ouro}55` : COR.line}`,
      boxShadow: destaque ? `0 0 0 1px ${COR.ouro}14, 0 10px 40px ${COR.ouro}14` : undefined,
    }}>
      <div style={{ fontSize: destaque ? 18 : 13, fontWeight: 800, marginBottom: destaque ? 12 : 8, color: destaque ? COR.ouro : undefined }}>{titulo}</div>
      {carga.tipo === 'carregando' && <div style={{ fontSize: 12, color: COR.muted }}>Carregando…</div>}
      {carga.tipo === 'erro' && <div style={{ fontSize: 12, color: COR.muted }}>Ranking indisponível.</div>}
      {carga.tipo === 'ok' && carga.linhas.length === 0 && (
        <div style={{ fontSize: 12, color: COR.muted }}>Ninguém no ranking ainda.</div>
      )}
      {carga.tipo === 'ok' && carga.linhas.length > 0 && (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: destaque ? 10 : 6 }}>
          {carga.linhas.map((l, k) => (
            <li key={l.id} style={{ display: 'grid', gridTemplateColumns: `${destaque ? 32 : 24}px minmax(0, 1fr) auto`, gap: 8, alignItems: 'baseline', fontSize: destaque ? 15 : 13 }}>
              <span style={{ fontWeight: 800, color: k === 0 ? COR.ouro : COR.muted, textAlign: 'right' }}>{destaque && k < 3 ? ['🥇', '🥈', '🥉'][k] : `${k + 1}º`}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700 }}>{l.nome}</span>
                <span style={{ fontSize: 11, color: COR.muted }}>Andar {l.andar}</span>
              </span>
              <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{l.pontos.toLocaleString('pt-BR')}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

type Envio = { tipo: 'pronto' } | { tipo: 'salvando' } | { tipo: 'salvo'; posicao: number | null; recorde?: number } | { tipo: 'erro'; msg: string }

/** Uma gravação por partida: o pai troca a `key` a cada jogo novo. */
export function SalvarNoRanking({ pontos, andar, onda, dificuldade, corBotao, onSalvo }: {
  pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade; corBotao: string; onSalvo?: () => void
}) {
  const [nome, setNome] = useState(lerNome)
  const [envio, setEnvio] = useState<Envio>({ tipo: 'pronto' })
  const [conflito, setConflito] = useState<string | null>(null)
  const chave = chaveDoNome(nome)
  const consulta = useDonoDoNome(nome, envio.tipo !== 'salvo')

  if (!ranking || pontos <= 0) return null
  const fonte = ranking
  const dica = conflito !== null && conflito === chave ? 'outro' : consulta

  const salvar = async () => {
    const entrada = entradaParaSalvar({ nome, pontos, andar, onda, dificuldade })
    if (!entrada) { setEnvio({ tipo: 'erro', msg: 'Digite seu nome.' }); return }
    const chaveEntrada = chaveDoNome(entrada.nome)
    if (!chaveEntrada) { setEnvio({ tipo: 'erro', msg: 'Use letras ou números no nome.' }); return }
    setEnvio({ tipo: 'salvando' })
    try {
      const r = await fonte.salvar(entrada)
      if (r.tipo === 'nomeComDono') {
        setConflito(chaveEntrada)
        setEnvio({ tipo: 'erro', msg: MSG_COM_DONO })
        return
      }
      gravarNomeLocal(entrada.nome)
      limparPendenteSeSalvo(entrada.pontos)
      setNome(entrada.nome)
      setEnvio(r.tipo === 'recordeMantido' ? { tipo: 'salvo', posicao: null, recorde: r.recorde } : { tipo: 'salvo', posicao: r.posicao })
      onSalvo?.()
    } catch (err) {
      console.error('Falha ao salvar no ranking:', err)
      setEnvio({ tipo: 'erro', msg: 'Não deu para salvar. Tente de novo.' })
    }
  }

  const travado = envio.tipo === 'salvando' || envio.tipo === 'salvo'
  return (
    <form
      onSubmit={ev => { ev.preventDefault(); if (!travado) void salvar() }}
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, width: 'min(300px, 100%)' }}
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          value={nome}
          onChange={ev => { setNome(ev.target.value); if (envio.tipo === 'erro') setEnvio({ tipo: 'pronto' }) }}
          maxLength={NOME_MAX * 2}
          placeholder="Seu nome"
          aria-label="Seu nome"
          disabled={travado}
          autoComplete="nickname"
          style={{
            flex: 1, minWidth: 0, padding: '10px 12px', borderRadius: 10, fontSize: 16, fontFamily: 'inherit',
            background: '#000', color: COR.ink, border: `1px solid ${COR.line}`,
          }}
        />
        <button type="submit" disabled={travado} style={{
          border: `1px solid ${corBotao}80`, background: `${corBotao}26`, color: corBotao, borderRadius: 10,
          padding: '10px 12px', fontSize: 13, fontWeight: 800, fontFamily: 'inherit',
          cursor: travado ? 'default' : 'pointer', opacity: travado ? 0.5 : 1, whiteSpace: 'nowrap',
        }}>
          {envio.tipo === 'salvando' ? 'Salvando…' : 'Salvar no ranking'}
        </button>
      </div>
      {envio.tipo !== 'salvo' && envio.tipo !== 'erro' && dica === 'meu' && (
        <div style={{ fontSize: 12, color: COR.muted, textAlign: 'center' }}>✓ Nome seu neste aparelho</div>
      )}
      {envio.tipo !== 'salvo' && envio.tipo !== 'erro' && dica === 'outro' && (
        <div role="alert" style={{ fontSize: 12, color: COR.erro, textAlign: 'center' }}>{MSG_COM_DONO}</div>
      )}
      {envio.tipo === 'salvo' && (
        <div role="status" style={{ fontSize: 13, fontWeight: 800, color: COR.ouro, textAlign: 'center' }}>
          {envio.recorde !== undefined ? msgRecorde(envio.recorde) : envio.posicao ? `Salvo! Você ficou em ${envio.posicao}º lugar.` : 'Salvo!'}
        </div>
      )}
      {envio.tipo === 'erro' && <div role="alert" style={{ fontSize: 12, color: COR.erro, textAlign: 'center' }}>{envio.msg}</div>}
    </form>
  )
}

const lugar = (posicao: number | null) => (posicao ? ` — ${posicao}º lugar` : '')

type Auto = { tipo: 'salvando' } | { tipo: 'salvo'; nome: string; posicao: number | null } | { tipo: 'recorde'; recorde: number } | { tipo: 'falhou'; msg: string }

/**
 * Fim de jogo: com nome guardado, salva sozinho. Sem nome, ou se falhar (sem rede, nome de outro),
 * mostra o formulário. A pendente do aparelho segura a pontuação até dar certo.
 */
export function FimDeJogoRanking(props: { pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade; corBotao: string }) {
  const { pontos, andar, onda, dificuldade } = props
  const [nome] = useState(lerNomeLocal)
  const [auto, setAuto] = useState<Auto | null>(() => (nome && ranking && pontos > 0 ? { tipo: 'salvando' } : null))
  const tentou = useRef(false)
  useEffect(() => {
    if (!nome || !ranking || pontos <= 0 || tentou.current) return
    tentou.current = true
    const entrada = entradaParaSalvar({ nome, pontos, andar, onda, dificuldade })
    if (!entrada) { setAuto({ tipo: 'falhou', msg: 'Digite seu nome.' }); return }
    ranking.salvar(entrada).then(r => {
      if (r.tipo === 'nomeComDono') { setAuto({ tipo: 'falhou', msg: MSG_COM_DONO }); return }
      limparPendenteSeSalvo(entrada.pontos)
      setAuto(r.tipo === 'recordeMantido' ? { tipo: 'recorde', recorde: r.recorde } : { tipo: 'salvo', nome: entrada.nome, posicao: r.posicao })
    }, err => {
      console.error('Falha ao salvar no ranking:', err)
      setAuto({ tipo: 'falhou', msg: 'Não deu para salvar agora. A pontuação fica guardada neste aparelho.' })
    })
  }, [nome, pontos, andar, onda, dificuldade])

  if (!ranking || pontos <= 0) return null
  if (auto?.tipo === 'salvando') return <div role="status" style={{ fontSize: 13, color: COR.muted }}>Salvando no ranking como {nome}…</div>
  if (auto?.tipo === 'recorde') return <div role="status" style={{ fontSize: 13, color: COR.muted, textAlign: 'center' }}>{msgRecorde(auto.recorde)}</div>
  if (auto?.tipo === 'salvo') {
    return <div role="status" style={{ fontSize: 13, fontWeight: 800, color: COR.ouro, textAlign: 'center' }}>Salvo no ranking como {auto.nome}{lugar(auto.posicao)}</div>
  }
  return (
    <>
      {auto?.tipo === 'falhou' && <div role="alert" style={{ fontSize: 12, color: COR.erro, textAlign: 'center', maxWidth: 300 }}>{auto.msg}</div>}
      <SalvarNoRanking {...props} />
    </>
  )
}

/** Cartão da página inicial: pontuação que ficou sem salvar (app fechado na tela do nome). */
export function PendenteCard() {
  const [pendente, setPendente] = useState<Pendente | null>(lerPendente)
  const [salvo, setSalvo] = useState(false)
  if (!pendente || !ranking) return null
  const descartar = () => {
    if (!confirm(`Descartar ${pendente.pontos.toLocaleString('pt-BR')} pts? Não dá para desfazer.`)) return
    descartarPendente()
    setPendente(null)
  }
  return (
    <section aria-label="Pontuação não salva" style={{
      background: '#2a1d05', border: `1px solid ${COR.ouro}88`, borderRadius: 16, padding: 16,
      display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center',
    }}>
      <div style={{ fontSize: 15, fontWeight: 800, color: COR.ouro }}>
        {salvo ? 'Pronto!' : `Você tem uma pontuação não salva: ${pts(pendente.pontos)} (Andar ${pendente.andar})`}
      </div>
      <SalvarNoRanking pontos={pendente.pontos} andar={pendente.andar} onda={pendente.onda} dificuldade={pendente.dificuldade} corBotao={COR.ouro} onSalvo={() => setSalvo(true)} />
      {!salvo && (
        <button type="button" onClick={descartar} style={{
          background: 'none', border: 'none', color: COR.muted, fontSize: 12, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit',
        }}>Descartar</button>
      )}
    </section>
  )
}

/**
 * Pede o nome do ranking antes de jogar. `onConfirmar` roda dentro do clique (sem await):
 * quem chama pode pedir tela cheia ali mesmo.
 */
export function PedirNome({ onConfirmar, onSemNome, onFechar, rotulo = 'Jogar' }: {
  onConfirmar: (nome: string) => void; onSemNome?: () => void; onFechar: () => void; rotulo?: string
}) {
  const [nome, setNome] = useState(lerNome)
  const [erro, setErro] = useState<string | null>(null)
  const dica = useDonoDoNome(nome)
  const deOutro = dica === 'outro'
  const confirmar = () => {
    const limpo = limparNome(nome)
    if (!limpo || !chaveDoNome(limpo)) { setErro('Use letras ou números no nome.'); return }
    if (deOutro) return
    onConfirmar(gravarNomeLocal(limpo) ?? limpo)
  }
  const botao = (cor: string, cheio: boolean) => ({
    border: `1px solid ${cor}80`, background: cheio ? `${cor}26` : 'transparent', color: cor, borderRadius: 10,
    padding: '12px 14px', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer',
  })
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pedir-nome" onClick={onFechar} style={{
      position: 'fixed', inset: 0, zIndex: 300, background: '#000c', display: 'grid', placeItems: 'center', padding: 16,
    }}>
      <form onClick={ev => ev.stopPropagation()} onSubmit={ev => { ev.preventDefault(); confirmar() }} style={{
        width: 'min(340px, 100%)', background: COR.surface, border: `1px solid ${COR.line}`, borderRadius: 16, padding: 18,
        display: 'grid', gap: 10, color: COR.ink, fontFamily: '"Inter", system-ui, sans-serif',
      }}>
        <div id="pedir-nome" style={{ fontSize: 17, fontWeight: 800 }}>Seu nome no ranking</div>
        <input
          autoFocus value={nome} maxLength={NOME_MAX * 2} placeholder="Seu nome" aria-label="Seu nome" autoComplete="nickname"
          onChange={ev => { setNome(ev.target.value); setErro(null) }}
          style={{ padding: '12px', borderRadius: 10, fontSize: 16, fontFamily: 'inherit', background: '#000', color: COR.ink, border: `1px solid ${COR.line}` }}
        />
        {erro && <div role="alert" style={{ fontSize: 12, color: COR.erro }}>{erro}</div>}
        {!erro && dica === 'meu' && <div style={{ fontSize: 12, color: COR.muted }}>✓ Nome seu neste aparelho</div>}
        {!erro && deOutro && <div role="alert" style={{ fontSize: 12, color: COR.erro }}>{MSG_COM_DONO}</div>}
        <button type="submit" disabled={deOutro} style={{ ...botao('#ef4444', true), opacity: deOutro ? 0.5 : 1, cursor: deOutro ? 'default' : 'pointer' }}>{rotulo}</button>
        {onSemNome && <button type="button" onClick={onSemNome} style={botao(COR.muted, false)}>Jogar sem nome</button>}
      </form>
    </div>
  )
}
