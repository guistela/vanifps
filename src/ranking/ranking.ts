import type { NivelDificuldade } from '../jogo/cacadaLogica'
import { chaveDoNome, limparNome } from './nome'

export interface EntradaRanking { nome: string; pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade }
export interface LinhaRanking extends EntradaRanking { id: string }

/** Dono do nome visto deste aparelho. */
export type DonoDoNome = 'livre' | 'meu' | 'outro'
/** `posicao`: 1 = primeiro, ou null se não deu para contar. */
export type Gravacao = { tipo: 'salvo'; posicao: number | null } | { tipo: 'nomeComDono' }

export interface Ranking {
  top: () => Promise<LinhaRanking[]>
  /** Reserva o nome para este aparelho (se livre) e grava. Nome de outro não grava. */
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
): Ranking {
  let seq = 0
  const linhas: LinhaRanking[] = iniciais.map(e => ({ ...e, id: `m${++seq}` }))
  const donos = new Map(Object.entries(nomes))
  const dono = (nome: string) => {
    const chave = chaveDoNome(nome)
    return chave ? donos.get(chave) ?? null : null
  }
  return {
    top: async () => [...linhas].sort((a, b) => b.pontos - a.pontos).slice(0, TOP_RANKING),
    donoDoNome: async nome => situacaoDoNome(dono(nome), uid),
    salvar: async e => {
      const chave = chaveDoNome(e.nome)
      if (!chave) throw new Error('Nome sem letra nem número.')
      if (situacaoDoNome(dono(e.nome), uid) === 'outro') return { tipo: 'nomeComDono' }
      donos.set(chave, uid)
      const acima = linhas.filter(l => l.pontos > e.pontos).length
      linhas.push({ ...e, id: `m${++seq}` })
      return { tipo: 'salvo', posicao: acima + 1 }
    },
  }
}
