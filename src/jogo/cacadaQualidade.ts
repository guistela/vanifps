/** Multiplicadores da resolução interna (base 240 px de altura). */
export const QUALIDADES = [1, 1.5, 2, 2.5] as const
const ALTURA_BASE = 240
/** Mais que isso não melhora o retrô e só pesa. */
const ALTURA_MAX = 720
/** Média acima disso (abaixo de ~45 fps) desce um passo. */
export const QUADRO_LENTO_MS = 22

/** Passo cuja altura interna fica mais perto da altura real do canvas (css × dpr). */
export function escolherQualidade(cssW: number, cssH: number, dpr: number): number {
  void cssW
  const alvo = Math.min((cssH || 0) * (dpr || 0), ALTURA_MAX) / ALTURA_BASE
  if (!Number.isFinite(alvo) || alvo <= 1) return QUALIDADES[0]
  let melhor: number = QUALIDADES[0]
  for (const q of QUALIDADES) if (Math.abs(q - alvo) < Math.abs(melhor - alvo)) melhor = q
  return melhor
}

/** Só desce: subir sozinho no meio da partida faria a qualidade oscilar. */
export function ajustarQualidade(q: number, mediaMs: number): number {
  if (!(mediaMs > QUADRO_LENTO_MS)) return q
  const abaixo = QUALIDADES.filter(p => p < q)
  return abaixo.length ? abaixo[abaixo.length - 1] : QUALIDADES[0]
}
