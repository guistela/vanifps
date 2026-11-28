// Lança-escadas: projétil visível do jogador. A escadinha voa, gira e acerta o
// primeiro bicho que toca; na parede (ou no chão) quebra em três degraus. Puro.

import { MAPA, STATS_INIMIGO, altitude, alturaCorpo, ehParede, type Inimigo, type Jogador } from './cacadaLogica'

/** `z`: altura do centro acima do chão (olho a 0.5). `giro`: fase inicial do desenho. */
export interface EscadaVoando { x: number; y: number; z: number; vx: number; vy: number; vz: number; percorrido: number; giro: number }
export interface AcertoEscada { id: number; x: number; y: number; z: number; dirX: number; dirY: number }
export interface Caco { x: number; y: number; z: number; vx: number; vy: number; vz: number; giro: number; vida: number }

export const VEL_ESCADA = 9
export const ALCANCE_ESCADA = 12
export const DANO_ESCADA = 4
export const EMPURRAO_ESCADA = 0.45
/** Meio lado da escadinha no mundo (células). */
export const TAM_ESCADA = 0.1
const SAIDA = 0.3
/** Sai do cano, abaixo do olho (0.5), e sobe até cruzar a mira em `CRUZA_MIRA`: assim a mira não tapa a escada. */
const ALTURA_CANO = 0.36
const CRUZA_MIRA = 6
const PASSO = 0.08
const VIDA_CACO = 0.9
const GRAVIDADE = 6

export function lancarEscada(j: Jogador): EscadaVoando {
  const cx = Math.cos(j.ang), cy = Math.sin(j.ang)
  // Inclinação da mira (a mesma de `atirar`) mais a subida até cruzar a linha dela.
  const pitch = j.pitch ?? 0
  const subida = (0.5 - ALTURA_CANO) / CRUZA_MIRA
  return {
    x: j.x + cx * SAIDA, y: j.y + cy * SAIDA, z: ALTURA_CANO + (pitch + subida) * SAIDA,
    vx: cx * VEL_ESCADA, vy: cy * VEL_ESCADA, vz: (pitch + subida) * VEL_ESCADA, percorrido: 0, giro: 0,
  }
}

function tocou(e: { x: number; y: number; z: number }, i: Inimigo): boolean {
  const raio = 0.3 * Math.min(1.6, Math.max(0.6, STATS_INIMIGO[i.tipo].escala)) + TAM_ESCADA * 0.6
  if (Math.hypot(e.x - i.x, e.y - i.y) > raio) return false
  const base = altitude(i)
  return e.z >= base - TAM_ESCADA && e.z <= base + alturaCorpo(i.tipo) + TAM_ESCADA
}

/** Avança em passos curtos. Cada escada termina em no máximo um acerto ou uma quebra. */
export function atualizarEscadas(
  escadas: EscadaVoando[], inimigos: Inimigo[], mapa: number[][], dt: number,
): { escadas: EscadaVoando[]; acertos: AcertoEscada[]; quebras: { x: number; y: number; z: number }[] } {
  const vivas: EscadaVoando[] = []
  const acertos: AcertoEscada[] = []
  const quebras: { x: number; y: number; z: number }[] = []
  for (const e of escadas) {
    const vel = Math.hypot(e.vx, e.vy) || 1
    const passos = Math.max(1, Math.ceil((vel * dt) / PASSO))
    let { x, y, z, percorrido } = e
    let fim = false
    for (let k = 0; k < passos && !fim; k++) {
      x += (e.vx * dt) / passos
      y += (e.vy * dt) / passos
      z += (e.vz * dt) / passos
      percorrido += (vel * dt) / passos
      let alvo: Inimigo | null = null
      let melhor = Infinity
      for (const i of inimigos) {
        if (!tocou({ x, y, z }, i)) continue
        const d = Math.hypot(i.x - e.x, i.y - e.y)
        if (d < melhor) { melhor = d; alvo = i }
      }
      if (alvo) {
        acertos.push({ id: alvo.id, x, y, z, dirX: e.vx / vel, dirY: e.vy / vel })
        fim = true
      } else if (ehParede(x, y, mapa) || z <= 0.02 || z >= 0.98) {
        quebras.push({ x: x - (e.vx / vel) * PASSO, y: y - (e.vy / vel) * PASSO, z: Math.max(0.05, Math.min(0.95, z)) })
        fim = true
      } else if (percorrido >= ALCANCE_ESCADA) fim = true
    }
    if (!fim) vivas.push({ ...e, x, y, z, percorrido, giro: e.giro + dt * 9 })
  }
  return { escadas: vivas, acertos, quebras }
}

/** Três degraus soltos que espirram da batida e caem. `rng` em [0, 1). */
export function quebrarEscada(p: { x: number; y: number; z: number }, rng: () => number): Caco[] {
  return Array.from({ length: 3 }, () => {
    const a = rng() * Math.PI * 2
    const v = 0.6 + rng() * 0.9
    return { x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.8 + rng() * 1.2, giro: rng() * 6, vida: VIDA_CACO }
  })
}

export function atualizarCacos(cacos: Caco[], dt: number, mapa = MAPA): Caco[] {
  const saida: Caco[] = []
  for (const c of cacos) {
    const vida = c.vida - dt
    if (vida <= 0) continue
    const vz = c.vz - GRAVIDADE * dt
    const z = Math.max(0.03, c.z + vz * dt)
    const parado = z <= 0.03
    const nx = c.x + (parado ? 0 : c.vx * dt)
    const ny = c.y + (parado ? 0 : c.vy * dt)
    // Bateu na parede: perde a velocidade daquele eixo.
    const bateuX = ehParede(nx, c.y, mapa)
    const bateuY = ehParede(c.x, ny, mapa)
    saida.push({
      ...c, vida, z, vz: parado ? 0 : vz, vx: bateuX ? 0 : c.vx, vy: bateuY ? 0 : c.vy,
      x: bateuX ? c.x : nx, y: bateuY ? c.y : ny, giro: c.giro + (parado ? 0 : dt * 12),
    })
  }
  return saida
}
