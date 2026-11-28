import type { Inimigo, Jogador } from './cacadaLogica'

export interface ConfigFala { distancia: number; intervaloMs: number }
export const FALA_PADRAO: ConfigFala = { distancia: 6, intervaloMs: 2500 }

/**
 * Quem fala agora: o inimigo mais perto dentro de `distancia` que ainda não falou
 * nesta onda. Ninguém fala se houve fala há menos de `intervaloMs`.
 */
export function quemFala(
  inimigos: readonly Pick<Inimigo, 'id' | 'x' | 'y'>[],
  jogador: Pick<Jogador, 'x' | 'y'>,
  falados: ReadonlySet<number>,
  agora: number,
  ultimaFalaEm: number | null,
  cfg: ConfigFala = FALA_PADRAO,
): number | null {
  if (ultimaFalaEm !== null && agora - ultimaFalaEm < cfg.intervaloMs) return null
  let melhor: { id: number; d: number } | null = null
  for (const i of inimigos) {
    if (falados.has(i.id)) continue
    const d = Math.hypot(i.x - jogador.x, i.y - jogador.y)
    if (d > cfg.distancia) continue
    if (!melhor || d < melhor.d) melhor = { id: i.id, d }
  }
  return melhor?.id ?? null
}

/** Ganho 0..1 pela distância: cheio de perto, nunca abaixo de 0,25 dentro do raio. */
export function ganhoPorDistancia(d: number, alcance = FALA_PADRAO.distancia): number {
  return Math.max(0.25, Math.min(1, 1 - (d / alcance) * 0.75))
}

/** Pan estéreo -1..1 pelo ângulo relativo ao olhar (positivo: à direita na tela). */
export function panPorAngulo(angRelativo: number): number {
  return Math.max(-1, Math.min(1, Math.sin(angRelativo)))
}
