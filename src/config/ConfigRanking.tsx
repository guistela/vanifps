import { useCallback, useEffect, useState } from 'react'
import { Merge, Pencil, Plus, Trash2 } from 'lucide-react'
import { LIMITE_ADMIN, validarEdicao, validarNovaPontuacao, type LinhaAdmin, type NomeReservado, type RankingAdmin } from '../ranking/admin'
import { NOME_MAX } from '../ranking/nome'
import { melhorPorJogador, planoDeJuntar } from '../ranking/unico'
import { COR, botao, cartao } from './ui'

const DIFICULDADE = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' } as const
const PALAVRA = 'ZERAR'

const dataCurta = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—')
const campo = {
  minWidth: 0, padding: '10px 12px', borderRadius: 10, fontSize: 16, fontFamily: 'inherit',
  background: '#000', color: COR.texto, border: `1px solid ${COR.linha}`,
} as const
const botaoPequeno = { ...botao, padding: '6px 10px', fontSize: 13 } as const
const botaoIcone = { ...botao, padding: 8 } as const
const botaoPerigo = { ...botao, borderColor: COR.erro, color: COR.erro, background: `${COR.erro}1a` } as const

type Carga = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'ok'; linhas: LinhaAdmin[]; mais: boolean; nomes: NomeReservado[] }

/** Ranking global: editar, apagar, zerar e liberar nomes. */
export default function ConfigRanking({ admin, avisar }: { admin: RankingAdmin; avisar: (texto: string, erro?: boolean) => void }) {
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' })
  const [ocupado, setOcupado] = useState(false)
  const [editando, setEditando] = useState<{ id: string; nome: string; pontos: string; erro: string | null } | null>(null)
  const [zerando, setZerando] = useState(false)
  const [todas, setTodas] = useState(false)
  const [juntando, setJuntando] = useState<{ feitos: number; total: number } | null>(null)

  const carregar = useCallback(async () => {
    try {
      const [{ linhas, mais }, nomes] = await Promise.all([admin.listar(), admin.nomes()])
      setCarga({ tipo: 'ok', linhas, mais, nomes })
    } catch (err) {
      console.error('Falha ao ler o ranking:', err)
      setCarga({ tipo: 'erro' })
    }
  }, [admin])

  useEffect(() => { void carregar() }, [carregar])

  const tarefa = async (fn: () => Promise<void | string>, ok: string) => {
    setOcupado(true)
    try {
      avisar((await fn()) || ok)
    } catch (err) {
      console.error(err)
      avisar('Não deu certo. Tente de novo.', true)
    } finally {
      setOcupado(false)
      await carregar()
    }
  }

  const salvarEdicao = () => {
    if (!editando) return
    const v = validarEdicao(editando.nome, editando.pontos)
    if (!v.ok) { setEditando({ ...editando, erro: v.erro }); return }
    const id = editando.id
    void tarefa(async () => { await admin.editar(id, { nome: v.nome, pontos: v.pontos }); setEditando(null) }, 'Linha salva.')
  }

  if (carga.tipo === 'carregando') return <div style={cartao}>Carregando…</div>
  if (carga.tipo === 'erro') {
    return (
      <div style={cartao}>
        <div style={{ fontSize: 14 }}>Não deu para ler o ranking.</div>
        <button type="button" style={botao} onClick={() => { setCarga({ tipo: 'carregando' }); void carregar() }}>Tentar de novo</button>
      </div>
    )
  }

  const { linhas: entradas, mais, nomes } = carga
  const unicas = melhorPorJogador(entradas)
  const linhas = todas ? entradas : unicas
  const { gravar, apagar } = planoDeJuntar(entradas)
  const repetidas = entradas.length - unicas.length

  const juntar = () => {
    const extra = mais ? ' Também olha as linhas além das mostradas.' : ''
    if (!confirm(`Juntar duplicados? Cada jogador fica só com o recorde e ${repetidas.toLocaleString('pt-BR')} entrada(s) repetida(s) somem.${extra} Não dá para desfazer.`)) return
    setJuntando({ feitos: 0, total: 0 })
    void tarefa(async () => {
      try { await admin.juntarDuplicados((feitos, total) => setJuntando({ feitos, total })) } finally { setJuntando(null) }
    }, 'Duplicados juntados.')
  }
  return (
    <>
      <section style={cartao}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 16, flex: 1 }}>Ranking ({linhas.length}{mais ? '+' : ''} {todas ? 'entradas' : 'jogadores'})</h2>
          <button type="button" style={botao} disabled={ocupado || (gravar.length === 0 && apagar.length === 0 && !mais)} onClick={juntar}>
            <Merge size={16} /> Juntar duplicados
          </button>
          <button type="button" style={botaoPerigo} disabled={ocupado || (linhas.length === 0 && nomes.length === 0)} onClick={() => setZerando(true)}>
            <Trash2 size={16} /> Zerar ranking
          </button>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
          <input type="checkbox" checked={todas} onChange={ev => setTodas(ev.target.checked)} style={{ width: 18, height: 18 }} />
          Mostrar todas as entradas{repetidas > 0 ? ` (${repetidas.toLocaleString('pt-BR')} repetida${repetidas > 1 ? 's' : ''})` : ''}
        </label>
        {juntando && (
          <div role="status" style={{ fontSize: 13, color: COR.apagado }}>
            Juntando… {juntando.feitos.toLocaleString('pt-BR')} de {juntando.total.toLocaleString('pt-BR')}
          </div>
        )}
        {mais && <div style={{ fontSize: 13, color: COR.apagado }}>Mostrando os {LIMITE_ADMIN} maiores. Tem mais abaixo.</div>}
        {linhas.length === 0 && <div style={{ fontSize: 13, color: COR.apagado }}>Ninguém no ranking.</div>}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0 }}>
          {linhas.map((l, k) => (
            <li key={l.id} style={{ borderTop: k ? `1px solid ${COR.linha}` : 'none', padding: '10px 0', display: 'grid', gap: 8 }}>
              {editando?.id === l.id ? (
                <form onSubmit={ev => { ev.preventDefault(); salvarEdicao() }} style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px', gap: 8 }}>
                    <input aria-label="Nome" value={editando.nome} maxLength={NOME_MAX * 2} style={campo}
                      onChange={ev => setEditando({ ...editando, nome: ev.target.value, erro: null })} />
                    <input aria-label="Pontos" value={editando.pontos} inputMode="numeric" style={campo}
                      onChange={ev => setEditando({ ...editando, pontos: ev.target.value, erro: null })} />
                  </div>
                  {editando.erro && <div role="alert" style={{ fontSize: 13, color: COR.erro }}>{editando.erro}</div>}
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" style={botaoPequeno} disabled={ocupado} onClick={() => setEditando(null)}>Cancelar</button>
                    <button type="submit" style={{ ...botaoPequeno, borderColor: COR.ok, color: COR.ok }} disabled={ocupado}>Salvar</button>
                  </div>
                </form>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '32px minmax(0, 1fr) auto', gap: 8, alignItems: 'baseline' }}>
                    <span style={{ fontWeight: 800, color: k === 0 ? '#ffd88a' : COR.apagado, textAlign: 'right', fontSize: 13 }}>{k + 1}º</span>
                    <span style={{ minWidth: 0, fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.nome}</span>
                    <span style={{ fontWeight: 800, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{l.pontos.toLocaleString('pt-BR')}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 40 }}>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: COR.apagado }}>
                      Andar {l.andar} · Onda {l.onda} · {DIFICULDADE[l.dificuldade]} · {dataCurta(l.criadoEm)}
                    </span>
                    <button type="button" style={botaoIcone} disabled={ocupado} aria-label={`Editar ${l.nome}`} title="Editar"
                      onClick={() => setEditando({ id: l.id, nome: l.nome, pontos: String(l.pontos), erro: null })}>
                      <Pencil size={16} />
                    </button>
                    <button type="button" style={botaoIcone} disabled={ocupado} aria-label={`Apagar ${l.nome}`} title="Apagar"
                      onClick={() => { if (confirm(`Apagar "${l.nome}" (${l.pontos.toLocaleString('pt-BR')} pontos)?`)) void tarefa(() => admin.apagar(l.id), 'Linha apagada.') }}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      </section>

      <AdicionarPontuacao ocupado={ocupado} aoAdicionar={(e, ok) => void tarefa(async () => {
        const gravou = await admin.adicionar(e)
        ok()
        return gravou ? undefined : `${e.nome} já tem recorde maior ou igual. Nada mudou.`
      }, 'Pontuação adicionada.')} />

      <section style={cartao}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Nomes reservados ({nomes.length})</h2>
        <div style={{ fontSize: 13, color: COR.apagado }}>Cada nome fica preso ao aparelho que salvou primeiro. Liberar deixa outro aparelho usar, por exemplo quando alguém troca de celular.</div>
        {nomes.length === 0 && <div style={{ fontSize: 13, color: COR.apagado }}>Nenhum nome reservado.</div>}
        <div style={{ display: 'grid', gap: 0 }}>
          {nomes.map((n, k) => (
            <div key={n.chave} style={{ display: 'flex', alignItems: 'center', gap: 8, borderTop: k ? `1px solid ${COR.linha}` : 'none', padding: '8px 0' }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.nome}</span>
                <span style={{ display: 'block', fontSize: 12, color: COR.apagado, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.chave} · {dataCurta(n.criadoEm)}</span>
              </span>
              <button type="button" style={botaoPequeno} disabled={ocupado}
                onClick={() => { if (confirm(`Liberar o nome "${n.nome}"? Quem salvar primeiro fica com ele.`)) void tarefa(() => admin.liberarNome(n.chave), 'Nome liberado.') }}>
                Liberar
              </button>
            </div>
          ))}
        </div>
      </section>

      {zerando && <DialogoZerar admin={admin} aoFechar={async apagou => {
        setZerando(false)
        if (apagou) { avisar('Ranking zerado.'); setEditando(null) }
        await carregar()
      }} avisar={avisar} />}
    </>
  )
}

function DialogoZerar({ admin, aoFechar, avisar }: {
  admin: RankingAdmin; aoFechar: (apagou: boolean) => Promise<void>; avisar: (texto: string, erro?: boolean) => void
}) {
  const [texto, setTexto] = useState('')
  const [liberarNomes, setLiberarNomes] = useState(false)
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null)
  const rodando = progresso !== null

  const zerar = async () => {
    setProgresso({ feitos: 0, total: 0 })
    try {
      await admin.zerar(liberarNomes, (feitos, total) => setProgresso({ feitos, total }))
      await aoFechar(true)
    } catch (err) {
      console.error(err)
      avisar('Parou no meio. Abra de novo para terminar.', true)
      await aoFechar(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-zerar"
      style={{ position: 'fixed', inset: 0, background: '#000c', display: 'grid', placeItems: 'center', padding: 16, zIndex: 10 }}>
      <form onSubmit={ev => { ev.preventDefault(); if (texto === PALAVRA && !rodando) void zerar() }}
        style={{ ...cartao, width: 'min(420px, 100%)', borderColor: COR.erro }}>
        <h2 id="titulo-zerar" style={{ margin: 0, fontSize: 16, color: COR.erro }}>Zerar ranking</h2>
        <div style={{ fontSize: 14 }}>Apaga todas as pontuações. Não dá para desfazer.</div>
        <label style={{ display: 'grid', gap: 6, fontSize: 13, color: COR.apagado }}>
          Digite {PALAVRA} para confirmar
          <input value={texto} onChange={ev => setTexto(ev.target.value)} disabled={rodando} autoFocus
            autoCapitalize="characters" autoComplete="off" style={campo} />
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14 }}>
          <input type="checkbox" checked={liberarNomes} disabled={rodando} onChange={ev => setLiberarNomes(ev.target.checked)}
            style={{ width: 18, height: 18, marginTop: 1 }} />
          Liberar também os nomes reservados
        </label>
        {progresso && (
          <div role="status" style={{ fontSize: 13, color: COR.apagado }}>
            Apagando… {progresso.feitos.toLocaleString('pt-BR')} de {progresso.total.toLocaleString('pt-BR')}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" style={botao} disabled={rodando} onClick={() => void aoFechar(false)}>Cancelar</button>
          <button type="submit" style={{ ...botaoPerigo, opacity: texto === PALAVRA && !rodando ? 1 : 0.5 }} disabled={texto !== PALAVRA || rodando}>
            Apagar tudo
          </button>
        </div>
      </form>
    </div>
  )
}

const VAZIO = { nome: '', pontos: '', andar: '1', onda: '1', dificuldade: 'normal' }

/** Repõe pontuação perdida. Não reserva o nome: o jogador ainda pode salvar com ele. */
function AdicionarPontuacao({ ocupado, aoAdicionar }: {
  ocupado: boolean; aoAdicionar: (e: Parameters<RankingAdmin['adicionar']>[0], limpar: () => void) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [c, setC] = useState(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  const mudar = (p: Partial<typeof VAZIO>) => { setC({ ...c, ...p }); setErro(null) }
  if (!aberto) {
    return (
      <button type="button" style={{ ...botao, justifySelf: 'start' }} onClick={() => setAberto(true)}>
        <Plus size={16} /> Adicionar pontuação
      </button>
    )
  }
  const enviar = () => {
    const v = validarNovaPontuacao(c)
    if (!v.ok) { setErro(v.erro); return }
    aoAdicionar(v.entrada, () => { setC(VAZIO); setAberto(false) })
  }
  return (
    <form style={cartao} onSubmit={ev => { ev.preventDefault(); enviar() }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>Adicionar pontuação</h2>
      <div style={{ fontSize: 13, color: COR.apagado }}>Para repor uma pontuação perdida. Não reserva o nome. Se o jogador já tem recorde maior, fica o maior.</div>
      <input aria-label="Nome" placeholder="Nome" value={c.nome} maxLength={NOME_MAX * 2} style={campo} onChange={ev => mudar({ nome: ev.target.value })} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
        <input aria-label="Pontos" placeholder="Pontos" inputMode="numeric" value={c.pontos} style={campo} onChange={ev => mudar({ pontos: ev.target.value })} />
        <input aria-label="Andar" placeholder="Andar" inputMode="numeric" value={c.andar} style={campo} onChange={ev => mudar({ andar: ev.target.value })} />
        <input aria-label="Onda" placeholder="Onda" inputMode="numeric" value={c.onda} style={campo} onChange={ev => mudar({ onda: ev.target.value })} />
      </div>
      <select aria-label="Dificuldade" value={c.dificuldade} style={{ ...campo, appearance: 'auto' }} onChange={ev => mudar({ dificuldade: ev.target.value })}>
        {Object.entries(DIFICULDADE).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
      {erro && <div role="alert" style={{ fontSize: 13, color: COR.erro }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={botaoPequeno} disabled={ocupado} onClick={() => { setAberto(false); setErro(null) }}>Cancelar</button>
        <button type="submit" style={{ ...botaoPequeno, borderColor: COR.ok, color: COR.ok }} disabled={ocupado}>Adicionar</button>
      </div>
    </form>
  )
}
