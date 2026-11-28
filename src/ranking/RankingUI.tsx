import { useEffect, useState } from 'react'
import type { NivelDificuldade } from '../jogo/cacadaLogica'
import { ranking } from './fonte'
import { chaveDoNome, NOME_MAX } from './nome'
import { entradaParaSalvar, type DonoDoNome, type LinhaRanking } from './ranking'

const COR = { surface: '#141414', line: '#2a2a2a', ink: '#ffffff', muted: '#aaaaaa', ouro: '#ffd88a', erro: '#f87171' } as const
const CHAVE_NOME = 'vanifps:nomeRanking'
const MSG_COM_DONO = 'Esse nome já tem dono. Escolha outro.'

function lerNome(): string {
  try { return localStorage.getItem(CHAVE_NOME) ?? '' } catch { return '' }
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

type Envio = { tipo: 'pronto' } | { tipo: 'salvando' } | { tipo: 'salvo'; posicao: number | null } | { tipo: 'erro'; msg: string }

/** Uma gravação por partida: o pai troca a `key` a cada jogo novo. */
export function SalvarNoRanking({ pontos, andar, onda, dificuldade, corBotao }: {
  pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade; corBotao: string
}) {
  const [nome, setNome] = useState(lerNome)
  const [envio, setEnvio] = useState<Envio>({ tipo: 'pronto' })
  const [dono, setDono] = useState<{ chave: string; dono: DonoDoNome } | null>(null)
  const chave = chaveDoNome(nome)

  // Dica sob o campo: consulta o dono do nome 400 ms depois da última tecla.
  useEffect(() => {
    if (!ranking || !chave || envio.tipo === 'salvo') return
    const fonte = ranking
    let ativo = true
    const t = setTimeout(() => {
      fonte.donoDoNome(chave).then(d => { if (ativo) setDono({ chave, dono: d }) }, () => { /* dica é opcional */ })
    }, 400)
    return () => { ativo = false; clearTimeout(t) }
  }, [chave, envio.tipo])

  if (!ranking || pontos <= 0) return null
  const fonte = ranking
  const dica = dono && dono.chave === chave ? dono.dono : null

  const salvar = async () => {
    const entrada = entradaParaSalvar({ nome, pontos, andar, onda, dificuldade })
    if (!entrada) { setEnvio({ tipo: 'erro', msg: 'Digite seu nome.' }); return }
    const chaveEntrada = chaveDoNome(entrada.nome)
    if (!chaveEntrada) { setEnvio({ tipo: 'erro', msg: 'Use letras ou números no nome.' }); return }
    setEnvio({ tipo: 'salvando' })
    try {
      const r = await fonte.salvar(entrada)
      if (r.tipo === 'nomeComDono') {
        setDono({ chave: chaveEntrada, dono: 'outro' })
        setEnvio({ tipo: 'erro', msg: MSG_COM_DONO })
        return
      }
      try { localStorage.setItem(CHAVE_NOME, entrada.nome) } catch { /* sem storage */ }
      setNome(entrada.nome)
      setDono({ chave: chaveEntrada, dono: 'meu' })
      setEnvio({ tipo: 'salvo', posicao: r.posicao })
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
          {envio.posicao ? `Salvo! Você ficou em ${envio.posicao}º lugar.` : 'Salvo!'}
        </div>
      )}
      {envio.tipo === 'erro' && <div role="alert" style={{ fontSize: 12, color: COR.erro, textAlign: 'center' }}>{envio.msg}</div>}
    </form>
  )
}
