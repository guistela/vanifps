// Cena da queda da velhinha: ela tropeça e rola uma escadinha de 3 degraus.
// Pura: só a pose no tempo t. O desenho fica em cacadaModelo.

export const DURACAO_QUEDA_MS = 2200
export const DEGRAUS = 3
/** Medidas no espaço do modelo (antes da escala do bicho). */
export const ALTURA_DEGRAU = 0.12
export const PROF_DEGRAU = 0.22
/** Borda da frente do patamar de cima; os degraus descem daí para a frente. */
export const BORDA_PATAMAR = 0.11
export const FUNDO_PATAMAR = -0.24

const SURGE_MS = 250
const TROPECO_FIM_MS = 600
const DEGRAU_MS = 300
const ROLA_FIM_MS = TROPECO_FIM_MS + DEGRAUS * DEGRAU_MS
const SOME_MS = 400
const BENGALA_SOLTA_MS = 300
const BENGALA_VOO_MS = 700
const INCLINA_TROPECO = 1.1
/** Uma volta inteira rolando e termina de bruços. */
const INCLINA_FIM = Math.PI * 2 + Math.PI / 2
const PULO = 0.07

/** Onde ela fica no fim de cada degrau: patamar, 2º, 1º, chão. */
const PARADAS = [0.05, BORDA_PATAMAR + PROF_DEGRAU * 0.5, BORDA_PATAMAR + PROF_DEGRAU * 1.5, BORDA_PATAMAR + PROF_DEGRAU * 2 + 0.38]

export type FaseQueda = 'emPe' | 'tropeco' | 'rolando' | 'deitada'

export interface PoseQueda {
  fase: FaseQueda
  /** 0..1: a escada brotando do chão. */
  escada: number
  /** Giro do corpo para a frente, em radianos (0 em pé; sen = 1 de bruços). */
  inclinacao: number
  /** Altura do degrau sob ela. */
  alturaDegrau: number
  /** Quique acima do degrau. */
  pulo: number
  /** Quanto andou para a frente, escada abaixo. */
  deslocamento: number
  /** Ponta de baixo da bengala: à frente (x) e acima do chão (z), giro em radianos. */
  bengala: { solta: boolean; x: number; z: number; giro: number }
  alpha: number
}

const limitar = (v: number) => Math.max(0, Math.min(1, v))
const suave = (u: number) => u * u * (3 - 2 * u)

export function poseDaQueda(tMs: number): PoseQueda {
  const t = Math.max(0, tMs)
  const topo = DEGRAUS * ALTURA_DEGRAU
  const escada = suave(limitar(t / SURGE_MS))
  const alpha = limitar((DURACAO_QUEDA_MS - t) / SOME_MS)

  const ub = limitar((t - BENGALA_SOLTA_MS) / BENGALA_VOO_MS)
  const bengala = t < BENGALA_SOLTA_MS
    ? { solta: false, x: 0.25, z: 0, giro: 0 }
    : { solta: true, x: 0.25 + 0.95 * ub, z: ub >= 1 ? 0 : Math.max(0, (1 - ub) * 0.3 + 0.45 * Math.sin(Math.PI * ub)), giro: ub * Math.PI * 2.5 }
  const base = { escada, bengala, alpha }

  if (t < SURGE_MS) return { ...base, fase: 'emPe', inclinacao: 0, alturaDegrau: topo * escada, pulo: 0, deslocamento: 0 }
  if (t < TROPECO_FIM_MS) {
    const u = (t - SURGE_MS) / (TROPECO_FIM_MS - SURGE_MS)
    return { ...base, fase: 'tropeco', inclinacao: INCLINA_TROPECO * u * u, alturaDegrau: topo, pulo: 0, deslocamento: PARADAS[0] * u }
  }
  if (t < ROLA_FIM_MS) {
    const p = (t - TROPECO_FIM_MS) / DEGRAU_MS
    const k = Math.min(DEGRAUS - 1, Math.floor(p))
    const u = p - k
    return {
      ...base, fase: 'rolando',
      inclinacao: INCLINA_TROPECO + (INCLINA_FIM - INCLINA_TROPECO) * (p / DEGRAUS),
      alturaDegrau: ALTURA_DEGRAU * (DEGRAUS - k - suave(u)),
      pulo: Math.sin(Math.PI * u) * PULO,
      deslocamento: PARADAS[k] + (PARADAS[k + 1] - PARADAS[k]) * u,
    }
  }
  return { ...base, fase: 'deitada', inclinacao: INCLINA_FIM, alturaDegrau: 0, pulo: 0, deslocamento: PARADAS[DEGRAUS] }
}

export function quedaAtiva(inicio: number, agora: number): boolean {
  return agora - inicio < DURACAO_QUEDA_MS
}

/** Desvio do rumo da queda em relação à visada: de lado e um pouco para longe, para a cena ficar na tela. */
export const DESVIO_QUEDA = 1.1

/**
 * Para onde a escada desce: de lado para quem olha (a queda lê quase de perfil),
 * afastando-se um pouco, no lado com menos parede no caminho.
 */
export function rumoDaQueda(alvo: { x: number; y: number }, jogador: { x: number; y: number }, mapa: number[][], alcance = 1.3): number {
  const visada = Math.atan2(alvo.y - jogador.y, alvo.x - jogador.x)
  const livre = (ang: number) => [0.35, 0.7, alcance].filter(d => {
    const x = Math.floor(alvo.x + Math.cos(ang) * d), y = Math.floor(alvo.y + Math.sin(ang) * d)
    return mapa[y]?.[x] === 0
  }).length
  const a = visada + DESVIO_QUEDA, b = visada - DESVIO_QUEDA
  return livre(b) > livre(a) ? b : a
}
