import type { NivelDificuldade } from '../jogo/cacadaLogica'
import { chaveDoNome, limparNome } from './nome'
import { LIMITE_ADMIN, type LinhaAdmin, type RankingAdmin } from './admin'
import { melhorPorJogador, planoDeJuntar, posicaoEntre } from './unico'

export interface EntradaRanking { nome: string; pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade }
/** `chave`: falta só em docs antigos; aí vale a chave do nome. */
export interface LinhaRanking extends EntradaRanking { id: string; chave?: string | null }

/** Dono do nome visto deste aparelho. */
export type DonoDoNome = 'livre' | 'meu' | 'outro'
/** `posicao`: 1 = primeiro, ou null se não deu para contar. `recordeMantido`: a partida não passou do recorde, nada gravou. */
export type Gravacao = { tipo: 'salvo'; posicao: number | null } | { tipo: 'recordeMantido'; recorde: number } | { tipo: 'nomeComDono' }

export interface Ranking {
  top: () => Promise<LinhaRanking[]>
  /** Reserva o nome para este aparelho (se livre) e grava em ranking/{chave} só se bater o recorde. Nome de outro não grava. */
  salvar: (e: EntradaRanking) => Promise<Gravacao>
  donoDoNome: (nome: string) => Promise<DonoDoNome>
}

export function situacaoDoNome(donoUid: string | null, meuUid: string | null): DonoDoNome {
  if (donoUid === null) return 'livre'
  return donoUid === meuUid ? 'meu' : 'outro'
}

export const TOP_RANKING = 10
// Mesmos tetos de firestore.rules (match /ranking).
const LIMITES = { pontos: [0, 10_000_000], andar: [1, 999], onda: [1, 99] } as const

const prender = (v: number, [min, max]: readonly [number, number]) => Math.max(min, Math.min(max, Math.floor(v)))

/** Formato que a regra aceita. Nome vazio devolve null. */
export function entradaParaSalvar(e: EntradaRanking): EntradaRanking | null {
  const nome = limparNome(e.nome)
  if (!nome) return null
  return {
    nome,
    pontos: prender(e.pontos, LIMITES.pontos),
    andar: prender(e.andar, LIMITES.andar),
    onda: prender(e.onda, LIMITES.onda),
    dificuldade: e.dificuldade,
  }
}

/**
 * Ranking falso para o `?demo=1`: nada sai do navegador.
 * `nomes` mapeia chave → uid do dono, como a coleção `nomes/`.
 */
export function criarRankingMemoria(
  iniciais: readonly EntradaRanking[],
  { uid = 'eu', nomes = {} }: { uid?: string; nomes?: Record<string, string> } = {},
): Ranking & { admin: RankingAdmin } {
  let seq = 0
  const agora = () => new Date()
  let linhas: LinhaAdmin[] = iniciais.map(e => ({ ...e, id: `m${++seq}`, criadoEm: agora() }))
  const nomeDe = (chave: string) => iniciais.find(e => chaveDoNome(e.nome) === chave)?.nome ?? chave
  const donos = new Map(Object.entries(nomes).map(([chave, u]) => [chave, { uid: u, nome: nomeDe(chave), criadoEm: agora() }]))
  const dono = (nome: string) => {
    const chave = chaveDoNome(nome)
    return chave ? donos.get(chave)?.uid ?? null : null
  }
  const ordenadas = () => [...linhas].sort((a, b) => b.pontos - a.pontos)
  const gravar = (chave: string, e: EntradaRanking) => {
    linhas = [...linhas.filter(l => l.id !== chave), { ...e, id: chave, chave, criadoEm: agora() }]
  }
  return {
    top: async () => melhorPorJogador(ordenadas()).slice(0, TOP_RANKING).map(({ criadoEm: _, ...l }) => l),
    donoDoNome: async nome => situacaoDoNome(dono(nome), uid),
    salvar: async e => {
      const chave = chaveDoNome(e.nome)
      if (!chave) throw new Error('Nome sem letra nem número.')
      if (situacaoDoNome(dono(e.nome), uid) === 'outro') return { tipo: 'nomeComDono' }
      if (!donos.has(chave)) donos.set(chave, { uid, nome: e.nome, criadoEm: agora() })
      const atual = linhas.find(l => l.id === chave)
      if (atual && atual.pontos >= e.pontos) return { tipo: 'recordeMantido', recorde: atual.pontos }
      gravar(chave, e)
      return { tipo: 'salvo', posicao: posicaoEntre(ordenadas(), chave, e.pontos, false) }
    },
    admin: {
      listar: async () => {
        const todas = ordenadas()
        return { linhas: todas.slice(0, LIMITE_ADMIN), mais: todas.length > LIMITE_ADMIN }
      },
      editar: async (id, { nome, pontos }) => {
        linhas = linhas.map(l => (l.id === id ? { ...l, nome, pontos } : l))
      },
      apagar: async id => { linhas = linhas.filter(l => l.id !== id) },
      zerar: async (liberarNomes, progresso) => {
        const total = linhas.length
        linhas = []
        progresso(total, total)
        if (liberarNomes) donos.clear()
      },
      juntarDuplicados: async progresso => {
        const { gravar: novas, apagar } = planoDeJuntar(linhas)
        const total = novas.length + apagar.length
        const sai = new Set(apagar)
        const entram = novas.map(({ chave, de }) => ({ ...de, id: chave, chave }))
        const trocadas = new Set(entram.map(l => l.id))
        linhas = [...linhas.filter(l => !sai.has(l.id) && !trocadas.has(l.id)), ...entram]
        progresso(total, total)
      },
      nomes: async () => [...donos].map(([chave, d]) => ({ chave, nome: d.nome, criadoEm: d.criadoEm }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      liberarNome: async chave => { donos.delete(chave) },
      adicionar: async e => {
        const chave = chaveDoNome(e.nome)
        if (!chave) throw new Error('Nome sem letra nem número.')
        const atual = linhas.find(l => l.id === chave)
        if (atual && atual.pontos >= e.pontos) return false
        gravar(chave, e)
        return true
      },
    },
  }
}
