// Lógica pura da Caçada Insana: mapa em grade, raycasting, movimento, tiro e ondas.
// Sem canvas nem DOM — o componente só desenha o que sai daqui.

export type NivelDificuldade = 'facil' | 'normal' | 'dificil'
export type TipoComum = 'galinha' | 'galo' | 'pintinho' | 'peru' | 'cuspidor' | 'ovo' | 'urubu' | 'rato'
export type TipoChefe = 'galoGigante' | 'velhinha' | 'galinhaMae' | 'peruBlindado'
/** `'chefe'` é o chefe antigo: mantido por compatibilidade, age como `galoGigante`. `montarOnda` não gera mais. */
export type TipoInimigo = TipoComum | TipoChefe | 'chefe'

/** `pitch`: inclinação do olhar (tangente). Positivo olha para cima. */
export interface Jogador { x: number; y: number; ang: number; vida: number; pitch?: number }
export interface Inimigo {
  id: number; x: number; y: number; vida: number; tipo: TipoInimigo; proximoAtaqueEm: number
  ultimoAtaqueEm?: number; ang?: number; passos?: number
  /** Cuspidor e peruBlindado: próximo tiro de ovo. */
  proximoDisparoEm?: number
  /** galoGigante: fim da investida atual e início da próxima permitida. */
  investidaAte?: number
  proximaInvestidaEm?: number
  /** galinhaMae: próxima ninhada. */
  proximaInvocacaoEm?: number
  /** Altura da base do corpo acima do chão (voadores). Sem valor: `STATS_INIMIGO[tipo].voo ?? 0`. */
  alt?: number
  /** Vida ao nascer: barra do chefe e arranca-olho. */
  vidaMax?: number
}

/** Ovo arremessado. Velocidade em células por segundo. `de` = id de quem atirou; `tipo` = tipo dele (imagem do projétil). */
export interface Projetil { x: number; y: number; vx: number; vy: number; dano: number; de: number; tipo: TipoInimigo }

/** Quem lança projétil: só esses têm "Imagem do projétil" na config. */
export const TIPOS_ATIRADORES: TipoInimigo[] = ['cuspidor', 'peruBlindado']
export interface Explosao { x: number; y: number; raio: number }

export interface StatsInimigo {
  nome: string
  /** Vida base (antes de `cfg.vidaMult` e do multiplicador do andar). */
  vida: number
  /** Multiplica `cfg.velInimigo`. */
  vel: number
  /** Multiplica `cfg.danoInimigo` (bicada, ovo cuspido ou explosão). */
  dano: number
  /** Antes de `cfg.multPontos`. */
  pontos: number
  /** Tamanho do modelo; também alarga a mira. */
  escala: number
  /** Altura do corpo em células. Padrão: proporcional à escala. */
  altura?: number
  /** Altitude de cruzeiro dos voadores. */
  voo?: number
}

export const STATS_INIMIGO: Record<TipoInimigo, StatsInimigo> = {
  galinha: { nome: 'Galinha', vida: 2, vel: 1, dano: 1, pontos: 100, escala: 1 },
  galo: { nome: 'Galo', vida: 3, vel: 1.4, dano: 1, pontos: 200, escala: 1.05 },
  pintinho: { nome: 'Pintinho', vida: 1, vel: 1.9, dano: 0.4, pontos: 50, escala: 0.55 },
  peru: { nome: 'Peru', vida: 7, vel: 0.6, dano: 2.2, pontos: 400, escala: 1.3 },
  cuspidor: { nome: 'Galinha Cuspideira', vida: 2, vel: 0.9, dano: 0.9, pontos: 250, escala: 1 },
  ovo: { nome: 'Ovo Choco', vida: 1, vel: 1.6, dano: 2.5, pontos: 150, escala: 0.8 },
  urubu: { nome: 'Urubu', vida: 2, vel: 1.5, dano: 1, pontos: 300, escala: 0.9, altura: 0.4, voo: 1.05 },
  rato: { nome: 'Rato', vida: 1, vel: 2.2, dano: 0.6, pontos: 150, escala: 0.6, altura: 0.2 },
  galoGigante: { nome: 'Galo Gigante', vida: 14, vel: 0.7, dano: 2.5, pontos: 1500, escala: 1.6 },
  velhinha: { nome: 'Velhinha Corcunda', vida: 16, vel: 0.5, dano: 2.2, pontos: 1800, escala: 1.5, altura: 0.9 },
  galinhaMae: { nome: 'Galinha Mãe', vida: 18, vel: 0.55, dano: 2, pontos: 2000, escala: 1.7 },
  peruBlindado: { nome: 'Peru Blindado', vida: 30, vel: 0.45, dano: 3, pontos: 2500, escala: 1.6 },
  chefe: { nome: 'Galo Gigante', vida: 14, vel: 0.7, dano: 2.5, pontos: 1500, escala: 1.6 },
}

/** Ordem de rodízio dos chefes, um por andar. A velhinha fecha o 2º andar. */
export const CHEFES: readonly TipoChefe[] = ['galoGigante', 'velhinha', 'galinhaMae', 'peruBlindado']

export const PITCH_MAX = 0.5
const TOLERANCIA_VERTICAL = 0.12
const ALT_RASANTE = 0.3
const ALT_BICADA = 0.6
const VEL_SUBIDA = 1.4
const DIST_RASANTE = 1.8

export function altitude(i: Inimigo): number {
  return i.alt ?? STATS_INIMIGO[i.tipo].voo ?? 0
}

export function alturaCorpo(tipo: TipoInimigo): number {
  const s = STATS_INIMIGO[tipo]
  return s.altura ?? 0.93 * s.escala
}

export function inclinar(j: Jogador, delta: number): Jogador {
  return { ...j, pitch: Math.max(-PITCH_MAX, Math.min(PITCH_MAX, (j.pitch ?? 0) + delta)) }
}

export function ehChefe(tipo: TipoInimigo): boolean {
  return tipo === 'chefe' || (CHEFES as readonly TipoInimigo[]).includes(tipo)
}

export interface ConfigDificuldade {
  rotulo: string
  vidaJogador: number
  danoInimigo: number
  /** Células por segundo. */
  velInimigo: number
  cadenciaAtaqueMs: number
  inimigosBase: number
  inimigosPorOnda: number
  vidaMult: number
  multPontos: number
}

export const DIFICULDADES: Record<NivelDificuldade, ConfigDificuldade> = {
  facil: { rotulo: 'Fácil', vidaJogador: 150, danoInimigo: 6, velInimigo: 0.9, cadenciaAtaqueMs: 1100, inimigosBase: 3, inimigosPorOnda: 1, vidaMult: 1, multPontos: 1 },
  normal: { rotulo: 'Normal', vidaJogador: 100, danoInimigo: 10, velInimigo: 1.3, cadenciaAtaqueMs: 900, inimigosBase: 4, inimigosPorOnda: 2, vidaMult: 1, multPontos: 2 },
  dificil: { rotulo: 'Difícil', vidaJogador: 100, danoInimigo: 16, velInimigo: 1.8, cadenciaAtaqueMs: 700, inimigosBase: 5, inimigosPorOnda: 3, vidaMult: 1.5, multPontos: 3 },
}

// 0 = livre; 1 concreto, 2 tijolo, 3 metal (só muda a cor da parede).
export const MAPA: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 2, 2, 0, 0, 1],
  [1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 3, 0, 0, 3, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 3, 0, 0, 3, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
  [1, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 2, 2, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
]

export const ARENAS = [
  { nome: 'Galpão', mapa: MAPA, teto: '#1a1a1f', piso: '#302619' },
  { nome: 'Depósito', mapa: [
    '33333333333333',
    '30000000000003',
    '30333003330303',
    '30000000000303',
    '30033033000303',
    '30033033000003',
    '30000000003303',
    '30300333000003',
    '30300000000003',
    '33333333333333',
  ].map(linha => Array.from(linha, Number)), teto: '#172c35', piso: '#293640' },
  { nome: 'Pátio', mapa: [
    '22222222222222',
    '20000000000002',
    '20020000020002',
    '20020000020002',
    '20000000000002',
    '20002222200002',
    '20000000000002',
    '20020000020002',
    '20020000020002',
    '20000000000002',
    '22222222222222',
  ].map(linha => Array.from(linha, Number)), teto: '#293f54', piso: '#453322' },
]

/** `ceu`: andar aberto, com céu no lugar do teto. Voadores só aparecem nele. */
export interface Andar { nome: string; mapa: number[][]; teto: string; piso: string; elenco: readonly TipoComum[]; ceu?: string }

const grade = (linhas: string[]) => linhas.map(linha => Array.from(linha, Number))

// A célula (1,1) fica livre em todo andar: é onde o jogador nasce (INICIO).
export const ANDARES: Andar[] = [
  { nome: 'Galinheiro', teto: '#2a2118', piso: '#4a3a22', elenco: ['galinha', 'pintinho'], mapa: grade([
    '1111111111111111',
    '1000000000000001',
    '1000220000220001',
    '1000200000020001',
    '1000000330000001',
    '1000000330000001',
    '1000200000020001',
    '1000220000220001',
    '1000000000000001',
    '1003000000000301',
    '1000000000000001',
    '1111111111111111',
  ]) },
  { nome: 'Pasto', teto: '#2a2118', piso: '#3f5a26', ceu: '#6fa7d8', elenco: ['galinha', 'pintinho', 'urubu'], mapa: grade([
    '222222222222222222222222',
    '200000000000000000000002',
    '200000000000000000000002',
    '200030000000000000300002',
    '200000000000000000000002',
    '200000000000220000000002',
    '200000000000000000000002',
    '200000000000000000000002',
    '200300000000000000000302',
    '200000000000000000000002',
    '200000000022000000000002',
    '200000000000000000000002',
    '200000000000000000000002',
    '200030000000000000300002',
    '200000000000000000000002',
    '200000000000000000000002',
    '200000000000000000000002',
    '222222222222222222222222',
  ]) },
  { nome: 'Chocadeira', teto: '#3a2a12', piso: '#5c4520', elenco: ['galinha', 'pintinho', 'galo', 'ovo'], mapa: grade([
    '3333333333333333',
    '3000000000000003',
    '3033033033033003',
    '3000000000000003',
    '3000000000000003',
    '3033033033033003',
    '3000000000000003',
    '3000003333000003',
    '3000000000000003',
    '3033033033033003',
    '3000000000000003',
    '3333333333333333',
  ]) },
  { nome: 'Abatedouro', teto: '#1b2228', piso: '#3a3f44', elenco: ['galinha', 'galo', 'ovo', 'cuspidor'], mapa: grade([
    '2222222222222222',
    '2000002000000002',
    '2022002022220202',
    '2020000000020202',
    '2020222202000002',
    '2000000202022202',
    '2222020000020002',
    '2000020222000202',
    '2022000002002202',
    '2000022000000002',
    '2000000002200002',
    '2222222222222222',
  ]) },
  { nome: 'Silos', teto: '#2a2118', piso: '#5a4a30', ceu: '#d88a52', elenco: ['galo', 'ovo', 'urubu', 'rato'], mapa: grade([
    '111111111111111111111111',
    '100000000000000000000001',
    '100000000000000000000001',
    '100033000000000033000001',
    '100033000000000033000001',
    '100000000000000000000001',
    '100000000000000000000001',
    '100000000033000000000001',
    '100000000033000000000001',
    '100000000000000000000001',
    '100000000000000000000001',
    '100033000000000033000001',
    '100033000000000033000001',
    '100000000000000000000001',
    '100000000000000000000001',
    '100000000000000000000001',
    '100000000000000000000001',
    '111111111111111111111111',
  ]) },
  { nome: 'Ceia de Natal', teto: '#2b1416', piso: '#4b2a1c', elenco: ['galo', 'pintinho', 'ovo', 'cuspidor', 'peru'], mapa: grade([
    '1111111111111111',
    '1000000000000001',
    '1000000000000001',
    '1002222222222001',
    '1000000000000001',
    '1000300000030001',
    '1000300000030001',
    '1000000000000001',
    '1002222222222001',
    '1000000000000001',
    '1000000000000001',
    '1111111111111111',
  ]) },
]

export const ONDAS_POR_ANDAR = 4
/** Quanto a vida dos inimigos cresce a cada volta completa pelos andares. */
const REFORCO_POR_VOLTA = 0.5

export interface FaseOnda {
  /** Índice em ANDARES. */
  andar: number
  /** Andares já vencidos desde o começo, sem zerar na volta (decide o chefe). */
  andarGlobal: number
  /** Voltas completas pelos andares (0 na primeira). */
  ciclo: number
  arena: Andar
  ondaNoAndar: number
  ondasNoAndar: number
  temChefe: boolean
  tipoChefe?: TipoChefe
  /** Multiplica a vida dos inimigos em `montarOnda`. */
  multDificuldade: number
}

export function faseDaOnda(onda: number): FaseOnda {
  const indice = Math.max(0, Math.floor(onda) - 1)
  const andarGlobal = Math.floor(indice / ONDAS_POR_ANDAR)
  const andar = andarGlobal % ANDARES.length
  const ciclo = Math.floor(andarGlobal / ANDARES.length)
  const ondaNoAndar = (indice % ONDAS_POR_ANDAR) + 1
  const temChefe = ondaNoAndar === ONDAS_POR_ANDAR
  return {
    andar, andarGlobal, ciclo, arena: ANDARES[andar], ondaNoAndar, ondasNoAndar: ONDAS_POR_ANDAR, temChefe,
    tipoChefe: temChefe ? CHEFES[andarGlobal % CHEFES.length] : undefined,
    multDificuldade: 1 + REFORCO_POR_VOLTA * ciclo,
  }
}

export const INICIO = { x: 1.5, y: 1.5, ang: Math.PI / 4 }

const RAIO_JOGADOR = 0.2
const RAIO_INIMIGO = 0.3
/** Meia largura do alvo para a mira — generosa: no celular não há mira fina. */
const RAIO_ALVO = 0.4
const ALCANCE_ATAQUE = 0.6
/** Velhinha: a bengala alcança mais longe que a bicada. */
const ALCANCE_BENGALA = 1.15
const DIST_MIN_NASCER = 4
const MAX_INIMIGOS = 16

const VEL_PROJETIL = 4.5
const RAIO_PROJETIL = 0.08
const RAIO_ACERTO_PROJETIL = 0.35
/** Cuspidor: foge abaixo disto e atira até isto. */
const DIST_FUGA_CUSPIDOR = 3
const ALCANCE_CUSPIDOR = 6.5
const CADENCIA_CUSPIDOR = 2
const GATILHO_OVO = 0.7
export const RAIO_EXPLOSAO_OVO = 1.4
const ALCANCE_RAJADA = 9
const CADENCIA_RAJADA = 3
const ABERTURA_RAJADA = 0.22
const DANO_OVO_RAJADA = 0.8
const INVESTIDA_MIN = 1.5
const INVESTIDA_MAX = 9
const INVESTIDA_MS = 800
const INVESTIDA_RECARGA_MS = 4000
const INVESTIDA_VEL = 3.5
const NINHADA_MS = 6000
const NINHADA = 3

export function celula(x: number, y: number, mapa = MAPA): number {
  const cy = Math.floor(y)
  const cx = Math.floor(x)
  if (cy < 0 || cy >= mapa.length || cx < 0 || cx >= mapa[0].length) return 1
  return mapa[cy][cx]
}

export function ehParede(x: number, y: number, mapa = MAPA): boolean {
  return celula(x, y, mapa) !== 0
}

/** DDA: distância ao longo do raio até a primeira parede, lado atingido (0 = x, 1 = y) e tipo da parede. */
export function lancarRaio(ox: number, oy: number, ang: number, mapa = MAPA): { dist: number; lado: 0 | 1; tipo: number } {
  const dx = Math.cos(ang)
  const dy = Math.sin(ang)
  let mx = Math.floor(ox)
  let my = Math.floor(oy)
  const passoX = dx < 0 ? -1 : 1
  const passoY = dy < 0 ? -1 : 1
  const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx)
  const deltaY = dy === 0 ? Infinity : Math.abs(1 / dy)
  let ladoX = dx < 0 ? (ox - mx) * deltaX : (mx + 1 - ox) * deltaX
  let ladoY = dy < 0 ? (oy - my) * deltaY : (my + 1 - oy) * deltaY
  for (let i = 0; i < 64; i++) {
    let lado: 0 | 1
    if (ladoX < ladoY) {
      mx += passoX
      ladoX += deltaX
      lado = 0
    } else {
      my += passoY
      ladoY += deltaY
      lado = 1
    }
    const tipo = celula(mx + 0.5, my + 0.5, mapa)
    if (tipo !== 0) {
      const dist = lado === 0 ? ladoX - deltaX : ladoY - deltaY
      return { dist, lado, tipo }
    }
  }
  return { dist: 64, lado: 0, tipo: 1 }
}

function livre(x: number, y: number, r: number, mapa: number[][]): boolean {
  return !ehParede(x - r, y - r, mapa) && !ehParede(x + r, y - r, mapa) && !ehParede(x - r, y + r, mapa) && !ehParede(x + r, y + r, mapa)
}

/** Move com deslize nas paredes: cada eixo é testado sozinho, em passos curtos para não atravessar. */
function deslizar(x: number, y: number, mx: number, my: number, r: number, mapa: number[][]): { x: number; y: number } {
  const passos = Math.max(1, Math.ceil(Math.hypot(mx, my) / 0.1))
  const sx = mx / passos
  const sy = my / passos
  for (let i = 0; i < passos; i++) {
    if (livre(x + sx, y, r, mapa)) x += sx
    if (livre(x, y + sy, r, mapa)) y += sy
  }
  return { x, y }
}

/** Empurrão de um golpe forte: desliza `dist` na direção (dx, dy) sem atravessar parede. */
export function empurrar(i: Inimigo, dx: number, dy: number, dist: number, mapa = MAPA): Inimigo {
  const n = Math.hypot(dx, dy) || 1
  const p = deslizar(i.x, i.y, (dx / n) * dist, (dy / n) * dist, RAIO_INIMIGO, mapa)
  return { ...i, x: p.x, y: p.y }
}

export function andar(j: Jogador, passo: number, giro: number, lateral = 0, mapa = MAPA): Jogador {
  const ang = difAngulo(j.ang + giro, 0)
  const p = deslizar(j.x, j.y, Math.cos(ang) * passo - Math.sin(ang) * lateral, Math.sin(ang) * passo + Math.cos(ang) * lateral, RAIO_JOGADOR, mapa)
  return { ...j, ang, x: p.x, y: p.y }
}

export function difAngulo(a: number, b: number): number {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

/** Tiro com mira automática na horizontal e conferência da altura: pega o inimigo visível mais perto dentro do cone. */
export function atirar(j: Jogador, inimigos: Inimigo[], mapa = MAPA, alcance = Infinity, raio = RAIO_ALVO): { acertou: number | null } {
  let melhor: { id: number; dist: number } | null = null
  for (const i of inimigos) {
    const dist = Math.hypot(i.x - j.x, i.y - j.y)
    const ang = Math.atan2(i.y - j.y, i.x - j.x)
    if (dist > alcance) continue
    const tolerancia = Math.atan2(raio * Math.min(1.6, Math.max(0.7, STATS_INIMIGO[i.tipo].escala)), dist)
    if (Math.abs(difAngulo(ang, j.ang)) > tolerancia) continue
    if (lancarRaio(j.x, j.y, ang, mapa).dist < dist) continue
    // Altura que a mira cruza nessa distância (olho a 0.5 do chão).
    const alturaMira = 0.5 + (j.pitch ?? 0) * dist
    const base = altitude(i)
    if (alturaMira < base - TOLERANCIA_VERTICAL || alturaMira > base + alturaCorpo(i.tipo) + TOLERANCIA_VERTICAL) continue
    if (!melhor || dist < melhor.dist) melhor = { id: i.id, dist }
  }
  return { acertou: melhor?.id ?? null }
}

const VIZINHOS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export function rotasAte(j: Jogador, mapa: number[][]): Map<number, { x: number; y: number }> {
  const largura = mapa[0].length
  const origem = { x: Math.floor(j.x), y: Math.floor(j.y) }
  const rotas = new Map([[origem.y * largura + origem.x, origem]])
  const fila = [origem]
  for (const atual of fila) {
    for (const [dx, dy] of VIZINHOS) {
      const x = atual.x + dx
      const y = atual.y + dy
      const chave = y * largura + x
      if (mapa[y]?.[x] !== 0 || rotas.has(chave)) continue
      rotas.set(chave, atual)
      fila.push({ x, y })
    }
  }
  return rotas
}

function caminhar(i: Inimigo, ang: number, visivel: boolean, v: number, mapa: number[][], rotas: Map<number, { x: number; y: number }>): Inimigo {
  const cx = Math.floor(i.x)
  const cy = Math.floor(i.y)
  const rota = rotas.get(cy * mapa[0].length + cx)
  const obstaculo = !visivel || !livre(i.x + Math.cos(ang) * v, i.y + Math.sin(ang) * v, RAIO_INIMIGO, mapa)
  let rumo = ang
  if (obstaculo && rota) {
    // Alinha no corredor antes de contornar a quina.
    const tx = rota.y === cy ? rota.x + 0.5 : cx + 0.5
    const ty = rota.x === cx ? rota.y + 0.5 : cy + 0.5
    rumo = Math.atan2(ty - i.y, tx - i.x)
  }
  const p = deslizar(i.x, i.y, Math.cos(rumo) * v, Math.sin(rumo) * v, RAIO_INIMIGO, mapa)
  return { ...i, ...p, ang: rumo, passos: (i.passos ?? 0) + Math.hypot(p.x - i.x, p.y - i.y) }
}

function ovoCuspido(i: Inimigo, ang: number, dano: number, mapa: number[][]): Projetil {
  const fx = i.x + Math.cos(ang) * 0.3
  const fy = i.y + Math.sin(ang) * 0.3
  const ok = !ehParede(fx, fy, mapa)
  return { x: ok ? fx : i.x, y: ok ? fy : i.y, vx: Math.cos(ang) * VEL_PROJETIL, vy: Math.sin(ang) * VEL_PROJETIL, dano, de: i.id, tipo: i.tipo }
}

export interface ResultadoMovimento {
  /** Inimigos que seguem vivos (ovo que explodiu sai daqui). Não inclui `invocados`. */
  inimigos: Inimigo[]
  /** Soma de bicadas e explosões neste quadro. Ovos cuspidos não entram: o dano deles vem de `avancarProjeteis`. */
  dano: number
  disparos: Projetil[]
  /** Pintinhos da galinhaMae: o chamador concatena em `inimigos`. Ids já únicos. */
  invocados: Inimigo[]
  explosoes: Explosao[]
}

export function moverInimigos(
  inimigos: Inimigo[], j: Jogador, cfg: ConfigDificuldade, dtSeg: number, agora: number, mapa = MAPA, rotas = rotasAte(j, mapa),
): ResultadoMovimento {
  let dano = 0
  const prox: Inimigo[] = []
  const disparos: Projetil[] = []
  const invocados: Inimigo[] = []
  const explosoes: Explosao[] = []
  let proximoId = inimigos.reduce((m, i) => Math.max(m, i.id), -1) + 1
  for (const original of inimigos) {
    let i = original
    const stats = STATS_INIMIGO[i.tipo]
    const dx = j.x - i.x
    const dy = j.y - i.y
    const dist = Math.hypot(dx, dy)
    const ang = Math.atan2(dy, dx)
    const visivel = lancarRaio(i.x, i.y, ang, mapa).dist >= dist
    const v = cfg.velInimigo * stats.vel * dtSeg

    if (stats.voo !== undefined) {
      const alvo = visivel && dist <= DIST_RASANTE ? ALT_RASANTE : stats.voo
      const atual = altitude(i)
      const passo = VEL_SUBIDA * dtSeg
      i = { ...i, alt: atual > alvo ? Math.max(alvo, atual - passo) : Math.min(alvo, atual + passo) }
    }

    if (i.tipo === 'ovo') {
      if (dist <= GATILHO_OVO && visivel) {
        dano += Math.round(cfg.danoInimigo * stats.dano)
        explosoes.push({ x: i.x, y: i.y, raio: RAIO_EXPLOSAO_OVO })
        continue
      }
      prox.push(caminhar(i, ang, visivel, v, mapa, rotas))
      continue
    }

    if (i.tipo === 'galinhaMae') {
      if (i.proximaInvocacaoEm === undefined) i = { ...i, proximaInvocacaoEm: agora + NINHADA_MS / 2 }
      else if (agora >= i.proximaInvocacaoEm) {
        i = { ...i, proximaInvocacaoEm: agora + NINHADA_MS, ultimoAtaqueEm: agora }
        for (let k = 0; k < NINHADA && inimigos.length + invocados.length < MAX_INIMIGOS; k++) {
          const a = (i.ang ?? ang) + Math.PI + (k - (NINHADA - 1) / 2) * 1.1
          const px = i.x + Math.cos(a) * 0.7
          const py = i.y + Math.sin(a) * 0.7
          const pos = livre(px, py, RAIO_INIMIGO, mapa) ? { x: px, y: py } : { x: i.x, y: i.y }
          const vida = Math.ceil(STATS_INIMIGO.pintinho.vida * cfg.vidaMult)
          invocados.push({ id: proximoId++, ...pos, tipo: 'pintinho', vida, vidaMax: vida, proximoAtaqueEm: 0, ang: a })
        }
      }
    }

    const alcance = i.tipo === 'velhinha' ? ALCANCE_BENGALA : ALCANCE_ATAQUE
    if (dist <= alcance && visivel && altitude(i) <= ALT_BICADA) {
      if (agora < i.proximoAtaqueEm) prox.push({ ...i, ang })
      else {
        dano += Math.round(cfg.danoInimigo * stats.dano)
        prox.push({ ...i, ang, ultimoAtaqueEm: agora, proximoAtaqueEm: agora + cfg.cadenciaAtaqueMs })
      }
      continue
    }

    if (i.tipo === 'cuspidor' && visivel && dist < DIST_FUGA_CUSPIDOR) {
      // Recua de costas, sem rota: encurralado, a bicada acima resolve.
      const p = deslizar(i.x, i.y, -Math.cos(ang) * v, -Math.sin(ang) * v, RAIO_INIMIGO, mapa)
      prox.push({ ...i, ...p, ang, passos: (i.passos ?? 0) + Math.hypot(p.x - i.x, p.y - i.y) })
      continue
    }
    if (i.tipo === 'cuspidor' && visivel && dist <= ALCANCE_CUSPIDOR) {
      if (agora >= (i.proximoDisparoEm ?? 0)) {
        disparos.push(ovoCuspido(i, ang, Math.round(cfg.danoInimigo * stats.dano), mapa))
        i = { ...i, ultimoAtaqueEm: agora, proximoDisparoEm: agora + cfg.cadenciaAtaqueMs * CADENCIA_CUSPIDOR }
      }
      prox.push({ ...i, ang })
      continue
    }

    if (i.tipo === 'peruBlindado' && visivel && dist <= ALCANCE_RAJADA && agora >= (i.proximoDisparoEm ?? 0)) {
      for (const desvio of [-ABERTURA_RAJADA, 0, ABERTURA_RAJADA]) {
        disparos.push(ovoCuspido(i, ang + desvio, Math.round(cfg.danoInimigo * DANO_OVO_RAJADA), mapa))
      }
      i = { ...i, ultimoAtaqueEm: agora, proximoDisparoEm: agora + cfg.cadenciaAtaqueMs * CADENCIA_RAJADA }
    }

    let mult = 1
    if (i.tipo === 'galoGigante' || i.tipo === 'chefe') {
      if (visivel && dist >= INVESTIDA_MIN && dist <= INVESTIDA_MAX && agora >= (i.proximaInvestidaEm ?? 0) && agora >= (i.investidaAte ?? 0)) {
        i = { ...i, investidaAte: agora + INVESTIDA_MS, proximaInvestidaEm: agora + INVESTIDA_RECARGA_MS }
      }
      if (agora < (i.investidaAte ?? -Infinity)) mult = INVESTIDA_VEL
    }
    prox.push(caminhar(i, ang, visivel, v * mult, mapa, rotas))
  }
  return { inimigos: prox, dano, disparos, invocados, explosoes }
}

/** Move os ovos em passos curtos: some na parede, ou some e fere ao passar perto do jogador. */
export function avancarProjeteis(projeteis: Projetil[], j: Jogador, dtSeg: number, mapa = MAPA): { projeteis: Projetil[]; dano: number } {
  let dano = 0
  const vivos: Projetil[] = []
  for (const p of projeteis) {
    const passos = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dtSeg / 0.1))
    let { x, y } = p
    let fim = false
    for (let k = 0; k < passos && !fim; k++) {
      x += p.vx * dtSeg / passos
      y += p.vy * dtSeg / passos
      if (Math.hypot(x - j.x, y - j.y) <= RAIO_ACERTO_PROJETIL) {
        dano += p.dano
        fim = true
      } else if (!livre(x, y, RAIO_PROJETIL, mapa)) fim = true
    }
    if (!fim) vivos.push({ ...p, x, y })
  }
  return { projeteis: vivos, dano }
}

/** PRNG determinístico (mulberry32): a mesma semente gera a mesma onda. */
function rng(semente: number): () => number {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PESO_TIPO: Record<TipoComum, number> = { galinha: 3, galo: 2, pintinho: 2, peru: 1, cuspidor: 1.3, ovo: 1.5, urubu: 1.5, rato: 1.5 }
const BANDO_PINTINHO = 3

export interface OpcoesOnda {
  /** Padrão: elenco do andar de `faseDaOnda(onda)`. */
  elenco?: readonly TipoComum[]
  /** Padrão: chefe de `faseDaOnda(onda)`. `null` = sem chefe. */
  tipoChefe?: TipoChefe | null
  /** Padrão: `faseDaOnda(onda).multDificuldade`. */
  multDificuldade?: number
}

/** `mapa` só decide onde nascem; o elenco e o chefe vêm do andar da onda. Para jogar por andares, passe `faseDaOnda(onda).arena.mapa`. */
export function montarOnda(onda: number, cfg: ConfigDificuldade, j: Jogador, semente: number, mapa = MAPA, opcoes: OpcoesOnda = {}): Inimigo[] {
  const fase = faseDaOnda(onda)
  const elenco = opcoes.elenco ?? fase.arena.elenco
  const tipoChefe = opcoes.tipoChefe === undefined ? fase.tipoChefe : opcoes.tipoChefe ?? undefined
  const multDificuldade = opcoes.multDificuldade ?? fase.multDificuldade
  const rand = rng(semente * 7919 + onda)
  const livres: { x: number; y: number }[] = []
  for (let y = 0; y < mapa.length; y++) {
    for (let x = 0; x < mapa[0].length; x++) {
      const cx = x + 0.5
      const cy = y + 0.5
      if (mapa[y][x] === 0 && Math.hypot(cx - j.x, cy - j.y) >= DIST_MIN_NASCER) livres.push({ x: cx, y: cy })
    }
  }
  const tipos: TipoInimigo[] = []
  if (tipoChefe) tipos.push(tipoChefe)
  const qtd = Math.min(MAX_INIMIGOS, cfg.inimigosBase + (onda - 1) * cfg.inimigosPorOnda)
  const pesoTotal = elenco.reduce((soma, t) => soma + PESO_TIPO[t], 0)
  while (elenco.length > 0 && tipos.length < qtd) {
    let sorteio = rand() * pesoTotal
    const tipo = elenco.find(t => (sorteio -= PESO_TIPO[t]) < 0) ?? elenco[elenco.length - 1]
    const bando = tipo === 'pintinho' ? BANDO_PINTINHO : 1
    for (let k = 0; k < bando && tipos.length < qtd; k++) tipos.push(tipo)
  }

  return tipos.slice(0, livres.length).map((tipo, id) => {
    const pos = livres.splice(Math.floor(rand() * livres.length), 1)[0]
    const extraChefe = ehChefe(tipo) ? onda : 0
    const vida = Math.ceil((STATS_INIMIGO[tipo].vida + extraChefe) * cfg.vidaMult * multDificuldade)
    return { id, x: pos.x, y: pos.y, tipo, vida, vidaMax: vida, proximoAtaqueEm: 0 }
  })
}

/** Mirar com o polegar é mais difícil que com o mouse: no celular, os pontos valem mais. */
export const BONUS_CELULAR = 1.5

export function comBonusCelular(cfg: ConfigDificuldade, celular: boolean): ConfigDificuldade {
  return celular ? { ...cfg, multPontos: cfg.multPontos * BONUS_CELULAR } : cfg
}

// Arredonda: com o bônus do celular o multiplicador pode ser fracionário, e o ranking só aceita inteiro.
export function pontosAbate(tipo: TipoInimigo, cfg: ConfigDificuldade): number {
  return Math.round(STATS_INIMIGO[tipo].pontos * cfg.multPontos)
}

export function bonusOnda(onda: number, cfg: ConfigDificuldade): number {
  return Math.round(500 * onda * cfg.multPontos)
}

// --- Drops aleatórios no chão: armas e coxinha aparecem pelo mapa, além do que os bichos deixam. ---

export type DropChao = 'pulso' | 'dispersor' | 'metralhadora' | 'escada' | 'cura'
/** Distância mínima do jogador: o drop aparece para ser procurado, não no pé. */
export const DIST_MIN_DROP = 3
/** Chance de o drop ser coxinha; o resto é arma. */
const CHANCE_CURA_DROP = 0.35
const ARMAS_DROP: DropChao[] = ['pulso', 'dispersor', 'metralhadora', 'escada']

/**
 * Célula livre, a `DIST_MIN_DROP` ou mais do jogador e sem item em cima, e o tipo do drop.
 * `rng` em [0, 1): 1º sorteio escolhe a célula, 2º arma ou coxinha, 3º qual arma. null sem lugar.
 */
export function sortearDropNoChao(
  mapa: number[][],
  j: Pick<Jogador, 'x' | 'y'>,
  itens: { x: number; y: number }[],
  rng: () => number,
): { x: number; y: number; tipo: DropChao } | null {
  const ocupadas = new Set(itens.map((i) => `${Math.floor(i.x)},${Math.floor(i.y)}`))
  const livres: { x: number; y: number }[] = []
  for (let y = 0; y < mapa.length; y++)
    for (let x = 0; x < mapa[y].length; x++) {
      if (mapa[y][x] !== 0 || ocupadas.has(`${x},${y}`)) continue
      if (Math.hypot(x + 0.5 - j.x, y + 0.5 - j.y) < DIST_MIN_DROP) continue
      livres.push({ x: x + 0.5, y: y + 0.5 })
    }
  if (!livres.length) return null
  const lugar = livres[Math.min(livres.length - 1, Math.floor(rng() * livres.length))]
  const tipo = rng() >= 1 - CHANCE_CURA_DROP ? 'cura' : ARMAS_DROP[Math.min(ARMAS_DROP.length - 1, Math.floor(rng() * ARMAS_DROP.length))]
  return { ...lugar, tipo }
}

export interface ConfigDrops { intervaloMinMs: number; intervaloMaxMs: number; maxNoChao: number }
export const DROPS_CHAO: ConfigDrops = { intervaloMinMs: 18_000, intervaloMaxMs: 28_000, maxNoChao: 3 }

/** Hora de soltar outro? `sorteio` em [0, 1) escolhe o intervalo entre o mínimo e o máximo. */
export function devoSoltarDrop(agora: number, ultimoDropEm: number, noChao: number, cfg: ConfigDrops, sorteio: number): boolean {
  if (noChao >= cfg.maxNoChao) return false
  return agora - ultimoDropEm >= cfg.intervaloMinMs + sorteio * (cfg.intervaloMaxMs - cfg.intervaloMinMs)
}

/** Quanto dura o piscar vermelho do inimigo atingido. */
export const PISCAR_ACERTO_MS = 140

/** 1 no acerto, 0 no fim do piscar. `ate`: quando o piscar termina (Map de acertos). */
export function intensidadeAcerto(ate: number | undefined, agora: number): number {
  if (ate === undefined || ate <= agora) return 0
  return Math.min(1, (ate - agora) / PISCAR_ACERTO_MS)
}

/** Distância do drop de abate quando o bicho morre no pé do jogador: fora do raio de coleta (0,5). */
export const DIST_DROP_ABATE = 0.9

/**
 * Onde cai o item do bicho abatido. Morto de perto (soco, bicada), o item cairia dentro do
 * raio de coleta e sumiria no mesmo quadro; então é empurrado na direção do bicho, se couber.
 */
export function posicaoDoDrop(j: Pick<Jogador, 'x' | 'y'>, alvo: { x: number; y: number }, mapa: number[][]): { x: number; y: number } {
  const dx = alvo.x - j.x, dy = alvo.y - j.y
  const d = Math.hypot(dx, dy)
  if (d >= DIST_DROP_ABATE) return { x: alvo.x, y: alvo.y }
  const ux = d > 1e-6 ? dx / d : 1, uy = d > 1e-6 ? dy / d : 0
  const p = { x: j.x + ux * DIST_DROP_ABATE, y: j.y + uy * DIST_DROP_ABATE }
  return ehParede(p.x, p.y, mapa) ? { x: alvo.x, y: alvo.y } : p
}
