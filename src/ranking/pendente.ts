// Pontuação de fim de jogo ainda não salva no ranking. Fica no aparelho até salvar ou descartar:
// fechar o app na tela do nome não perde a partida.
import type { NivelDificuldade } from '../jogo/cacadaLogica'

export const CHAVE_PENDENTE = 'vanifps:pendente'

export interface Pendente { pontos: number; andar: number; onda: number; dificuldade: NivelDificuldade; em: number }
type Armazem = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const armazemPadrao = (): Armazem | null => { try { return localStorage } catch { return null } }
const DIFICULDADES = ['facil', 'normal', 'dificil']
const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function lerPendente(s: Armazem | null = armazemPadrao()): Pendente | null {
  try {
    const v = JSON.parse(s?.getItem(CHAVE_PENDENTE) ?? 'null') as Partial<Pendente> | null
    if (!v || !numero(v.pontos) || v.pontos <= 0 || !numero(v.andar) || !numero(v.onda) || !numero(v.em)) return null
    if (!DIFICULDADES.includes(v.dificuldade as string)) return null
    return { pontos: v.pontos, andar: v.andar, onda: v.onda, dificuldade: v.dificuldade as NivelDificuldade, em: v.em }
  } catch { return null }
}

/** Fica a maior das duas. */
export function mesclarPendente(atual: Pendente | null, novo: Pendente): Pendente {
  return atual && atual.pontos >= novo.pontos ? atual : novo
}

export function gravarPendente(novo: Pendente, s: Armazem | null = armazemPadrao()): void {
  if (novo.pontos <= 0) return
  try { s?.setItem(CHAVE_PENDENTE, JSON.stringify(mesclarPendente(lerPendente(s), novo))) } catch { /* sem storage */ }
}

export function descartarPendente(s: Armazem | null = armazemPadrao()): void {
  try { s?.removeItem(CHAVE_PENDENTE) } catch { /* sem storage */ }
}

/** Depois de salvar `pontos` no ranking: só some a pendente que essa gravação cobre. */
export function limparPendenteSeSalvo(pontos: number, s: Armazem | null = armazemPadrao()): void {
  const atual = lerPendente(s)
  if (atual && atual.pontos <= pontos) descartarPendente(s)
}
