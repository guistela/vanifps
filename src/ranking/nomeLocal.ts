import { chaveDoNome, limparNome } from './nome'

export const CHAVE_NOME = 'vanifps:nomeRanking'
type Armazem = Pick<Storage, 'getItem' | 'setItem'>
const armazemPadrao = (): Armazem | null => { try { return localStorage } catch { return null } }

/** Último nome usado neste aparelho. null: ainda sem nome. */
export function lerNomeLocal(s: Armazem | null = armazemPadrao()): string | null {
  try {
    const nome = limparNome(s?.getItem(CHAVE_NOME) ?? '')
    return nome && chaveDoNome(nome) ? nome : null
  } catch { return null }
}

/** Devolve o nome limpo, ou null se não serve. Sem storage, o nome vale só nesta sessão. */
export function gravarNomeLocal(nome: string, s: Armazem | null = armazemPadrao()): string | null {
  const limpo = limparNome(nome)
  if (!limpo || !chaveDoNome(limpo)) return null
  try { s?.setItem(CHAVE_NOME, limpo) } catch { /* sem storage */ }
  return limpo
}
