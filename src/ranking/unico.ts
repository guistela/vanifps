// Uma linha por jogador. Docs antigos (um por partida, id automático) ainda existem até o dono juntar.
import { chaveDoNome } from './nome'

export interface ComChave { id: string; nome: string; pontos: number; chave?: string | null }

/** Chave do jogador: a gravada no doc, ou a do nome nos docs antigos. */
export const chaveDaLinha = (l: ComChave): string | null => l.chave || chaveDoNome(l.nome)

/** O recorde de cada jogador, do maior para o menor. Empate fica com o primeiro da entrada. */
export function melhorPorJogador<T extends ComChave>(linhas: readonly T[]): T[] {
  const melhor = new Map<string, T>()
  linhas.forEach((l, k) => {
    const chave = chaveDaLinha(l) ?? `\0${k}`
    const atual = melhor.get(chave)
    if (!atual || l.pontos > atual.pontos) melhor.set(chave, l)
  })
  return [...melhor.values()].sort((a, b) => b.pontos - a.pontos)
}

/**
 * Lugar de `pontos` entre os jogadores de `linhas` (os maiores do ranking, sem o próprio `chave`).
 * `cheia`: a busca bateu no limite, então quem tem menos que o menor dela pode ter gente invisível na frente: null.
 */
export function posicaoEntre(linhas: readonly ComChave[], chave: string, pontos: number, cheia: boolean): number | null {
  if (cheia && linhas.length > 0 && pontos < Math.min(...linhas.map(l => l.pontos))) return null
  return 1 + melhorPorJogador(linhas).filter(l => chaveDaLinha(l) !== chave && l.pontos > pontos).length
}

export interface PlanoDeJuntar<T> { gravar: { chave: string; de: T }[]; apagar: string[] }

/** Para cada chave: a melhor vai para ranking/{chave}; as outras somem. ranking/{chave} nunca é apagado. */
export function planoDeJuntar<T extends ComChave>(linhas: readonly T[]): PlanoDeJuntar<T> {
  const grupos = new Map<string, T[]>()
  for (const l of linhas) {
    const chave = chaveDaLinha(l)
    if (!chave) continue
    grupos.set(chave, [...(grupos.get(chave) ?? []), l])
  }
  const plano: PlanoDeJuntar<T> = { gravar: [], apagar: [] }
  for (const [chave, grupo] of grupos) {
    const [melhor] = melhorPorJogador(grupo)
    if (!melhor) continue
    if (melhor.id !== chave) plano.gravar.push({ chave, de: melhor })
    plano.apagar.push(...grupo.filter(l => l.id !== chave).map(l => l.id))
  }
  return plano
}
