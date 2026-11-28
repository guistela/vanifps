/**
 * Agendador da trilha do arcade — "a tale of two clocks".
 *
 * O timer do JS acorda a cada poucos ms e agenda no relógio do áudio todos os
 * passos que caem dentro da janela à frente. O tempo fica firme porque quem
 * dita é `ctx.currentTime`, não o setInterval. Se o timer dormiu (aba em
 * segundo plano estrangula), não despeja os passos perdidos: ressincroniza.
 */

export const LOOKAHEAD_S = 0.12
/** Atraso a partir do qual a fila é descartada e recomeça do agora. */
export const RESYNC_S = 0.5

export interface EstadoAgenda {
  /** Quando toca o próximo passo, no relógio do áudio. */
  proximoEm: number
  passo: number
}

/** Passos a agendar agora e o estado depois deles. */
export function passosDevidos(estado: EstadoAgenda, agora: number, duracaoPasso: number): { agendar: Array<{ em: number; passo: number }>; estado: EstadoAgenda } {
  let { proximoEm, passo } = estado
  if (agora - proximoEm > RESYNC_S) proximoEm = agora
  const agendar: Array<{ em: number; passo: number }> = []
  while (proximoEm < agora + LOOKAHEAD_S) {
    agendar.push({ em: proximoEm, passo })
    proximoEm += duracaoPasso
    passo++
  }
  return { agendar, estado: { proximoEm, passo } }
}
