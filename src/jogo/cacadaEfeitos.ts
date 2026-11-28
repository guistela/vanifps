// Arranca-olho, headshot, sangue e barra do chefe: regras puras, sem canvas.
import { atirar, difAngulo, ehChefe, lancarRaio, pontosAbate, type ConfigDificuldade, type Inimigo, type Jogador, type TipoInimigo } from './cacadaLogica'

export const RECARGA_PODER_MS = 25_000
const ALCANCE_MIRA_PODER = 12
const RAIO_MIRA_PODER = 0.6
const ALCANCE_PODER = 8
const CONE_PODER = 0.5

/** `ultimoUsoEm` null: nunca usado na partida, já começa pronto. */
export function cargaPoder(ultimoUsoEm: number | null, agora: number): number {
  if (ultimoUsoEm === null) return 1
  return Math.max(0, Math.min(1, (agora - ultimoUsoEm) / RECARGA_PODER_MS))
}

export function poderPronto(ultimoUsoEm: number | null, agora: number): boolean {
  return cargaPoder(ultimoUsoEm, agora) >= 1
}

/** Bicho comum morre. Chefe perde metade da vida máxima. */
export function aplicarArrancaOlho(alvo: Pick<Inimigo, 'tipo' | 'vida'>, vidaMax: number): { vida: number; morreu: boolean } {
  const vida = ehChefe(alvo.tipo) ? alvo.vida - vidaMax / 2 : 0
  return vida <= 0 ? { vida: 0, morreu: true } : { vida, morreu: false }
}

/** Quem está na mira; senão, o mais perto à frente e à vista. null: sem alvo. */
export function alvoArrancaOlho(j: Jogador, inimigos: Inimigo[], mapa: number[][]): number | null {
  const naMira = atirar(j, inimigos, mapa, ALCANCE_MIRA_PODER, RAIO_MIRA_PODER).acertou
  if (naMira !== null) return naMira
  let melhor: { id: number; dist: number } | null = null
  for (const i of inimigos) {
    const dist = Math.hypot(i.x - j.x, i.y - j.y)
    if (dist > ALCANCE_PODER) continue
    const ang = Math.atan2(i.y - j.y, i.x - j.x)
    if (Math.abs(difAngulo(ang, j.ang)) >= CONE_PODER) continue
    if (lancarRaio(j.x, j.y, ang, mapa).dist < dist) continue
    if (!melhor || dist < melhor.dist) melhor = { id: i.id, dist }
  }
  return melhor?.id ?? null
}

export const MULT_HEADSHOT = 2
export const BONUS_HEADSHOT = 1.5

export function ehHeadshot(cabeca: { x: number; y: number; raio: number } | null, miraX: number, miraY: number): boolean {
  if (!cabeca) return false
  return Math.hypot(miraX - cabeca.x, miraY - cabeca.y) <= cabeca.raio
}

export function danoDoAcerto(dano: number, headshot: boolean): number {
  return headshot ? dano * MULT_HEADSHOT : dano
}

export function pontosDoAbate(tipo: TipoInimigo, cfg: ConfigDificuldade, headshot: boolean): number {
  const base = pontosAbate(tipo, cfg)
  return headshot ? Math.round(base * BONUS_HEADSHOT) : base
}

// --- Sangue: gotas em coordenadas da tela interna (px), com a profundidade de quem sangrou. ---

export interface GotaSangue {
  x: number; y: number; vx: number; vy: number
  /** ms restantes e totais: o alfa cai com a vida. */
  vida: number; vidaMax: number
  tam: number
  /** Profundidade da fonte: some na coluna em que a parede está mais perto. */
  z: number
}

export const GRAVIDADE_SANGUE = 260
export const MAX_SANGUE = 400

export function atualizarSangue(gotas: readonly GotaSangue[], dtSeg: number): GotaSangue[] {
  const saida: GotaSangue[] = []
  for (const g of gotas) {
    const vida = g.vida - dtSeg * 1000
    if (vida <= 0) continue
    const vy = g.vy + GRAVIDADE_SANGUE * dtSeg
    saida.push({ ...g, x: g.x + g.vx * dtSeg, y: g.y + vy * dtSeg, vy, vida })
  }
  return saida
}

export function qtdSangue(dano: number, headshot: boolean): number {
  const base = Math.min(40, 4 + Math.round(dano * 3))
  return headshot ? base * 3 : base
}

/** `rng` em [0, 1). Gotas saem para os lados e para cima; a gravidade puxa depois. */
export function gerarSangue(x: number, y: number, z: number, qtd: number, grande: boolean, rng: () => number): GotaSangue[] {
  // Mais longe, menor e mais lento na tela.
  const perto = Math.max(0.35, Math.min(1.6, 2.5 / Math.max(0.5, z)))
  return Array.from({ length: qtd }, () => {
    const ang = -Math.PI / 2 + (rng() - 0.5) * Math.PI * 1.6
    const vel = (25 + rng() * (grande ? 110 : 70)) * perto
    const vida = 350 + rng() * (grande ? 550 : 350)
    return {
      x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel - 15 * perto, vida, vidaMax: vida,
      tam: ((grande ? 1.6 : 0.9) + rng() * (grande ? 2 : 1.1)) * perto, z,
    }
  })
}

export function adicionarSangue(gotas: readonly GotaSangue[], novas: readonly GotaSangue[]): GotaSangue[] {
  const todas = gotas.concat(novas)
  return todas.length > MAX_SANGUE ? todas.slice(todas.length - MAX_SANGUE) : todas
}

// --- Barra do chefe ---

export interface ChefeNaBarra { id: number; tipo: TipoInimigo; vida: number; vidaMax: number }

/** Até 2 chefes vivos, o mais ferido (menor fração de vida) primeiro. */
export function chefesNaBarra(inimigos: readonly Inimigo[]): ChefeNaBarra[] {
  return inimigos
    .filter(i => ehChefe(i.tipo))
    .map(i => ({ id: i.id, tipo: i.tipo, vida: Math.max(0, i.vida), vidaMax: Math.max(i.vidaMax ?? i.vida, i.vida, 1) }))
    .sort((a, b) => a.vida / a.vidaMax - b.vida / b.vidaMax)
    .slice(0, 2)
}

// --- Vidas e respawn ---

export const VIDAS_JOGADOR = 3
export const RESPAWN_MS = 3000
export const INVULNERAVEL_MS = 2000
/** Quem estiver mais perto que isto do ponto de volta é levado para longe. */
export const DIST_SEGURA_RESPAWN = 3

/** `vidasRestantes`: vidas antes desta queda, contando a atual. */
export function aoMorrer(vidasRestantes: number, agora: number): { fimDeJogo: boolean; vidasRestantes: number; voltaEm: number | null } {
  const restam = Math.max(0, vidasRestantes - 1)
  return restam === 0 ? { fimDeJogo: true, vidasRestantes: 0, voltaEm: null } : { fimDeJogo: false, vidasRestantes: restam, voltaEm: agora + RESPAWN_MS }
}

export function emRespawn(voltaEm: number | null, agora: number): boolean {
  return voltaEm !== null && agora < voltaEm
}

export function contagemRespawn(voltaEm: number, agora: number): number {
  return Math.max(0, Math.ceil((voltaEm - agora) / 1000))
}

export function invulneravel(protegidoAte: number | null, agora: number): boolean {
  return protegidoAte !== null && agora < protegidoAte
}

/** Leva para células livres distantes (a mais longe primeiro, uma por bicho) quem nasceria colado no jogador. */
export function afastarDoInicio(inimigos: readonly Inimigo[], inicio: { x: number; y: number }, mapa: number[][]): Inimigo[] {
  const ocupadas = new Set(inimigos.map(i => `${Math.floor(i.x)},${Math.floor(i.y)}`))
  const livres: { x: number; y: number; d: number }[] = []
  for (let y = 0; y < mapa.length; y++)
    for (let x = 0; x < mapa[y].length; x++) {
      const d = Math.hypot(x + 0.5 - inicio.x, y + 0.5 - inicio.y)
      if (mapa[y][x] === 0 && d >= DIST_SEGURA_RESPAWN + 1 && !ocupadas.has(`${x},${y}`)) livres.push({ x: x + 0.5, y: y + 0.5, d })
    }
  livres.sort((a, b) => b.d - a.d)
  return inimigos.map(i => {
    if (Math.hypot(i.x - inicio.x, i.y - inicio.y) >= DIST_SEGURA_RESPAWN) return i
    const lugar = livres.shift()
    return lugar ? { ...i, x: lugar.x, y: lugar.y, alt: undefined } : i
  })
}
