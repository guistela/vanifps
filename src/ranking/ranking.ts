import type { NivelDificuldade } from '../jogo/cacadaLogica'
import { limparNome } from './nome'

export interface EntradaRanking { nome: string; pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade }
export interface LinhaRanking extends EntradaRanking { id: string }

export interface Ranking {
  top: () => Promise<LinhaRanking[]>
  /** Grava e devolve a posição (1 = primeiro), ou null se não deu para contar. */
  salvar: (e: EntradaRanking) => Promise<number | null>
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

/** Ranking falso para o `?demo=1`: nada sai do navegador. */
export function criarRankingMemoria(iniciais: readonly EntradaRanking[]): Ranking {
  let seq = 0
  const linhas: LinhaRanking[] = iniciais.map(e => ({ ...e, id: `m${++seq}` }))
  return {
    top: async () => [...linhas].sort((a, b) => b.pontos - a.pontos).slice(0, TOP_RANKING),
    salvar: async e => {
      const acima = linhas.filter(l => l.pontos > e.pontos).length
      linhas.push({ ...e, id: `m${++seq}` })
      return acima + 1
    },
  }
}
