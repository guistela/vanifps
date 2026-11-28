import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Eye, Heart, Maximize, Pause, Play, RotateCw, Settings } from 'lucide-react'
import { createSfx, type ArcadeSfx } from './arcadeSfx'
import { desenharInimigo, desenharQueda, projetarCabeca, type QuedaVelhinha } from './cacadaModelo'
import { quedaAtiva, rumoDaQueda } from './cacadaQueda'
import { ARMAS, ORDEM_ARMAS, cheia, coletar, criarArsenal, gastar, podeUsar, proximaArma, trocar, type Arma, type Arsenal } from './cacadaArsenal'
import { desenharArmaNaMao } from './cacadaArmasVisual'
import { olharComMouse } from './cacadaMouse'
import { ajustarQualidade, escolherQualidade } from './cacadaQualidade'
import { emojiSprite } from './arcadeSprites'
import { desenharFotoNaCabeca, prepararFotos } from './fotoSprite'
import {
  DANO_ESCADA, EMPURRAO_ESCADA, TAM_ESCADA, atualizarCacos, atualizarEscadas, lancarEscada, quebrarEscada,
  type Caco, type EscadaVoando,
} from './cacadaEscadas'
import { fotoDoInimigo } from './fotosInimigo'
import { quemFala } from './falas'
import { criarVozes } from './vozes'
import { DIST_SOM_VIVO, escolherSonsVivos, midiaDoMonstro, somDeMonstroLiberado, somVivoDevido, type MidiaMonstro } from './somMonstro'
import { FimDeJogoRanking, PedirNome } from '../ranking/RankingUI'
import { lerNomeLocal } from '../ranking/nomeLocal'
import { gravarPendente } from '../ranking/pendente'
import type { ConfigEfeitos } from '../midia/efeitos'
import {
  INVULNERAVEL_MS, RECARGA_PODER_MS, VIDAS_JOGADOR, adicionarSangue, afastarDoInicio, alvoArrancaOlho, aoMorrer, aplicarArrancaOlho,
  atualizarSangue, cargaPoder, chefesNaBarra, contagemRespawn, danoDoAcerto, ehHeadshot, emRespawn, gerarSangue, invulneravel,
  poderPronto, pontosDoAbate, qtdSangue, type ChefeNaBarra, type GotaSangue,
} from './cacadaEfeitos'
import { modoDemo } from '../demo'
import type { FotoMidia, Midia } from '../midia/tipos'
import type { ConfigsMonstros } from '../midia/monstros'
import {
  DIFICULDADES, INICIO, comBonusCelular, BONUS_CELULAR, type ConfigDificuldade,
  STATS_INIMIGO, TIPOS_ATIRADORES, alturaCorpo, altitude, andar, atirar, empurrar, avancarProjeteis, bonusOnda, devoSoltarDrop, difAngulo, DROPS_CHAO, ehChefe, faseDaOnda, inclinar, intensidadeAcerto, lancarRaio, posicaoDoDrop, montarOnda, moverInimigos, PISCAR_ACERTO_MS, rotasAte, sortearDropNoChao,
  type Andar, type Projetil,
  type Inimigo, type Jogador, type NivelDificuldade, type TipoInimigo,
} from './cacadaLogica'

/** Som de quem está vivo: no máximo 2 juntos. Som de morte: no máximo 3 sobrepostos. */
const MAX_SONS_VIVOS = 2
const MAX_SONS_MORTE = 3
const ALCANCE_SOM_MORTE = 12

const MG = {
  page: '#0a0a0a',
  surface: '#141414',
  card: '#1c1c1c',
  ink: '#ffffff',
  muted: '#aaaaaa',
  line: '#2a2a2a',
  lineStrong: '#3a3a3a',
  accent: '#38bdf8',
} as const

// Raycasting em canvas 2D (estilo FPS dos anos 90): 3D sem WebGL nem biblioteca.
// Resolução interna baixa e esticada com pixelated — leve até em celular fraco.
const RW = 320
const RH = 240
// 72°: a cena parece mais longe que nos 60° antigos.
const FOV = Math.PI * 0.4
const TAN_MEIO_FOV = Math.tan(FOV / 2)
const VEL_JOGADOR = 2.6
const VEL_GIRO = 2.4
const VEL_INCLINAR = 1.2
/** Toque mais curto e mais parado que isso é tiro, não mira. */
const TAP_PX = 14
const TAP_MS = 260
const RAJADA_TAP_MS = 320
type Drop = Exclude<Arma, 'soco'> | 'cura'
const CHANCE_COXINHA = 0.2
const CURA_COXINHA = 25
const PAUSA_ENTRE_ONDAS_MS = 1600
const CHAVE_DIFICULDADE = 'vanifps:dificuldade'
const CHAVE_VOLUME = 'vanifps:volumeMusica'
const CHAVE_VOLUME_VOZES = 'vanifps:volumeVozes'
const CHAVE_RECORDE = 'vanifps:recorde'
const CHAVE_FALAS = 'vanifps:falasMonstros'

const ITEM_EMOJI: Record<Drop, string> = { cura: '🍗', pulso: '🔋', dispersor: '📦', metralhadora: '🧰', escada: '🪜' }
const COR_PAREDE: Record<number, [number, number, number]> = {
  1: [125, 125, 132],
  2: [150, 64, 52],
  3: [72, 112, 142],
}

// Letra grossa com sombra dura: leitura de FPS dos anos 90 sem pesar na tela pequena.
const HUD_TEXTO: CSSProperties = {
  fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', fontWeight: 800,
  letterSpacing: '0.04em', textShadow: '1px 1px 0 #000, -1px 0 0 #000',
}

type Etapa = 'menu' | 'jogando' | 'pausado' | 'fim'
/** `chao`: drop aleatório do mapa (conta no teto); sem ele, deixado por um bicho. */
interface Item { tipo: Drop; x: number; y: number; chao?: boolean }
interface Hud {
  score: number; vida: number; vidaMax: number; onda: number; andar: number; restam: number; arsenal: Arsenal
  vidas: number
  /** Segundos da contagem de volta; 0 fora dela. */
  respawn: number
  protegido: boolean
  /** 0..1 em passos de 2%: o HUD não re-renderiza a cada quadro. */
  cargaPoder: number
  chefes: (ChefeNaBarra & { atingido: boolean })[]
}
const HUD_INICIAL: Hud = { score: 0, vida: 100, vidaMax: 100, onda: 1, andar: 1, restam: 0, arsenal: criarArsenal(), vidas: VIDAS_JOGADOR, respawn: 0, protegido: false, cargaPoder: 1, chefes: [] }

/** Olho arrancado voando da cabeça do bicho para a câmera. */
interface OlhoVoando { x: number; y: number; raio: number; inicio: number; giro: number }
const VOO_OLHO_MS = 600

interface Estado {
  jogador: Jogador
  inimigos: Inimigo[]
  itens: Item[]
  onda: number
  score: number
  proximoTiroEm: number
  danoAte: number
  proximaDorEm: number
  distanciaPasso: number
  acertos: Map<number, number>
  proximaOndaEm: number
  aviso: string
  avisoAte: number
  semente: number
  arena: Andar
  projeteis: Projetil[]
  /** Lança-escadas: escadinhas voando e degraus soltos da quebra. */
  escadas: EscadaVoando[]
  cacos: Caco[]
  explosoes: { x: number; y: number; ate: number }[]
  arsenal: Arsenal
  /** Arma do último golpe: a animação termina com ela mesmo se a munição acabou. */
  ataque: Arma
  ataqueEm: number
  /** Drops aleatórios no chão: quando saiu o último e o sorteio do próximo intervalo. */
  ultimoDropEm: number
  sorteioDrop: number
  golpes: number
  tempo: number
  celulaJogador: number
  rotas: ReturnType<typeof rotasAte>
  /** Quem já falou nesta onda: cada bicho fala no máximo uma vez por onda. */
  falados: Set<number>
  ultimaFalaEm: number | null
  /** Último som "vivo" de cada inimigo (tempo de jogo). Zera na morte e na troca de onda. */
  ultimoSomVivo: Map<number, number>
  vidas: number
  /** Fim da contagem depois de cair; null jogando. */
  voltaEm: number | null
  protegidoAte: number | null
  poderUsadoEm: number | null
  sangue: GotaSangue[]
  olhos: OlhoVoando[]
  vinhetaAte: number
  /** Texto curto perto da mira (HEADSHOT!, Sem alvo). */
  popup: { texto: string; cor: string; ate: number } | null
  /** Respingos na borda da tela (headshot fatal de perto). */
  respingos: { x: number; y: number; r: number }[]
  respingoAte: number
  /** Velhinhas mortas rolando a escadinha: só enfeite, já saíram de `inimigos`. */
  quedas: QuedaVelhinha[]
}

interface Recorde { score: number; onda: number; andar: number; nivel: NivelDificuldade }

function lerRecorde(): Recorde | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_RECORDE) ?? 'null')
    if (v && typeof v === 'object' && typeof (v as Recorde).score === 'number') return v as Recorde
  } catch { /* storage bloqueado ou lixo: sem recorde */ }
  return null
}

/** Grava só se bater o recorde. Devolve o recorde vigente. */
function gravarRecorde(novo: Recorde): Recorde {
  const atual = lerRecorde()
  if (atual && atual.score >= novo.score) return atual
  try { localStorage.setItem(CHAVE_RECORDE, JSON.stringify(novo)) } catch { /* sem storage */ }
  return novo
}

function lerVolume(chave: string, padrao: number): number {
  try {
    const v = Number(localStorage.getItem(chave))
    if (localStorage.getItem(chave) !== null && Number.isFinite(v)) return Math.max(0, Math.min(1, v))
  } catch { /* storage bloqueado: usa o padrão */ }
  return padrao
}

function lerFalas(): boolean {
  try { return localStorage.getItem(CHAVE_FALAS) !== 'desligadas' } catch { return true }
}

function lerDificuldade(): NivelDificuldade {
  try {
    const v = localStorage.getItem(CHAVE_DIFICULDADE)
    if (v === 'facil' || v === 'normal' || v === 'dificil') return v
  } catch { /* storage bloqueado: usa o padrão */ }
  return 'normal'
}

function novoEstado(nivel: NivelDificuldade): Estado {
  const arena = faseDaOnda(1).arena
  const cfg = DIFICULDADES[nivel]
  const jogador: Jogador = { ...INICIO, vida: cfg.vidaJogador }
  const semente = Math.floor(Math.random() * 1e9)
  return {
    jogador,
    inimigos: montarOnda(1, cfg, jogador, semente, arena.mapa),
    itens: [{ x: 2.5, y: 1.5, tipo: armaAleatoria() }],
    onda: 1,
    score: 0,
    proximoTiroEm: 0,
    danoAte: 0,
    proximaDorEm: 0,
    distanciaPasso: 0,
    acertos: new Map(),
    proximaOndaEm: 0,
    aviso: `ANDAR 1 · ${faseDaOnda(1).arena.nome.toUpperCase()}`,
    avisoAte: 1500,
    semente,
    arena,
    projeteis: [],
    escadas: [],
    cacos: [],
    explosoes: [],
    arsenal: criarArsenal(),
    ataque: 'soco',
    ataqueEm: -1e9,
    ultimoDropEm: 0,
    sorteioDrop: Math.random(),
    golpes: 0,
    tempo: 0,
    celulaJogador: -1,
    rotas: new Map(),
    falados: new Set(),
    ultimaFalaEm: null,
    ultimoSomVivo: new Map(),
    vidas: VIDAS_JOGADOR,
    voltaEm: null,
    protegidoAte: null,
    poderUsadoEm: null,
    sangue: [],
    olhos: [],
    vinhetaAte: 0,
    popup: null,
    respingos: [],
    respingoAte: 0,
    quedas: [],
  }
}

/** Demo: bicho novo uns passos à frente, no primeiro ponto livre da linha de visão. */
function botarNaFrente(e: Estado, tipo: TipoInimigo) {
  const j = e.jogador
  for (let d = ehChefe(tipo) ? 5 : 3; d >= 1.2; d -= 0.4) {
    const x = j.x + Math.cos(j.ang) * d, y = j.y + Math.sin(j.ang) * d
    if (lancarRaio(j.x, j.y, j.ang, e.arena.mapa).dist < d + 0.3) continue
    const vida = STATS_INIMIGO[tipo].vida + (ehChefe(tipo) ? 2 : 0)
    const id = e.inimigos.reduce((m, i) => Math.max(m, i.id), -1) + 1
    e.inimigos.push({ id, x, y, tipo, vida, vidaMax: vida, proximoAtaqueEm: e.tempo + 2500, ang: j.ang + Math.PI })
    return
  }
}

function armaAleatoria(): Exclude<Arma, 'soco'> {
  const r = Math.random()
  return r < 0.42 ? 'pulso' : r < 0.67 ? 'dispersor' : r < 0.85 ? 'metralhadora' : 'escada'
}

// Focal fixo: tela mais larga (celular deitado) abre o campo de visão para os
// lados sem achatar nem esticar a cena.
const FOCAL = RW / (2 * TAN_MEIO_FOV)
// Escala vertical encolhe na mesma proporção do focal (era RH com 60°): sem achatar nem esticar.
// Parede, sprite, modelo, cabeça e horizonte usam este valor, e a mira (atirar) bate com o desenho.
const ESCALA_V = RH * FOCAL / (RW / (2 * Math.tan(Math.PI / 6)))
const RW_MAX = 640

/**
 * Resolução interna = base (rw × RH) vezes `q`. Focal e escala vertical crescem junto:
 * a cena e a mira ficam iguais, só com mais pixels. HUD do canvas desenha em
 * coordenadas da base sob `scale(q)`.
 */
interface Tela {
  q: number; rw: number; rh: number; focal: number; escalaV: number
  meioFov: number; angulos: Float32Array; correcoes: Float32Array; zbuf: Float32Array
}

function criarTela(rwBase: number, q: number): Tela {
  const rw = Math.round((rwBase * q) / 2) * 2
  const rh = Math.round(RH * q)
  const focal = FOCAL * q
  const angulos = Float32Array.from({ length: rw }, (_, x) => Math.atan((x - rw / 2) / focal))
  return {
    q, rw, rh, focal, escalaV: ESCALA_V * q,
    meioFov: Math.atan(rw / 2 / focal), angulos, correcoes: angulos.map(a => Math.cos(a)), zbuf: new Float32Array(rw),
  }
}

/** Largura interna que acompanha a proporção da tela, em pares para a mira cair no pixel do meio. */
function larguraParaTela(w: number, h: number): number {
  return Math.min(RW_MAX, Math.max(RW, Math.round((RH * w) / h / 2) * 2))
}

/** Fotos prontas para o quadro: só entram na escolha as que decodificaram. */
interface FotosProntas {
  sprites: Map<string, HTMLCanvasElement>; lista: FotoMidia[]; porTipo: Map<TipoInimigo, string>
  /** Imagem do projétil de quem atira (`TIPOS_ATIRADORES`). */
  projetilPorTipo: Map<TipoInimigo, string>
}

/** Olhar para cima desce o horizonte (y-shear): a mira fica sempre no meio. */
function horizonteDe(j: Jogador, t: Tela): number {
  return t.rh / 2 + (j.pitch ?? 0) * t.escalaV
}

/** Ponto do mundo (z = altura acima do chão) na tela interna. null atrás da câmera. */
function projetarPonto(x: number, y: number, z: number, j: Jogador, t: Tela): { x: number; y: number; perp: number } | null {
  const ang = difAngulo(Math.atan2(y - j.y, x - j.x), j.ang)
  const perp = Math.hypot(x - j.x, y - j.y) * Math.cos(ang)
  if (perp <= 0.15) return null
  return { x: t.rw / 2 + Math.tan(ang) * t.focal, y: horizonteDe(j, t) + (0.5 - z) * t.escalaV / perp, perp }
}

/** Recorta o desenho às colunas em que nada da parede fica na frente. false se nada aparece. */
function recortarPeloZbuf(ctx: CanvasRenderingContext2D, x0: number, x1: number, perp: number, t: Tela): boolean {
  const a = Math.max(0, Math.floor(x0))
  const b = Math.min(t.rw - 1, Math.ceil(x1))
  let algum = false
  let inicio = -1
  ctx.beginPath()
  for (let x = a; x <= b + 1; x++) {
    const visivel = x <= b && t.zbuf[x] > perp
    if (visivel && inicio < 0) inicio = x
    if (!visivel && inicio >= 0) {
      ctx.rect(inicio, 0, x - inicio, t.rh)
      algum = true
      inicio = -1
    }
  }
  if (algum) ctx.clip()
  return algum
}

const MADEIRA = '#b07a3e'
const MADEIRA_ESCURA = '#4a2c14'
const DEGRAUS = 4

/** Escadinha de perfil: triângulo retângulo em degraus, centrada em (0, 0), meio lado `s`. */
function perfilEscada(ctx: CanvasRenderingContext2D, s: number) {
  const w = (2 * s) / DEGRAUS
  ctx.beginPath()
  ctx.moveTo(-s, s)
  ctx.lineTo(s, s)
  ctx.lineTo(s, -s)
  for (let i = 1; i < DEGRAUS; i++) {
    ctx.lineTo(s - i * w, -s + (i - 1) * w)
    ctx.lineTo(s - i * w, -s + i * w)
  }
  ctx.lineTo(-s, -s + (DEGRAUS - 1) * w)
  ctx.closePath()
}

function desenharEscadinha(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, giro: number, luz: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(giro)
  perfilEscada(ctx, s)
  ctx.fillStyle = MADEIRA
  ctx.fill()
  if (luz < 1) { ctx.fillStyle = `rgba(0,0,0,${(1 - luz) * 0.8})`; ctx.fill() }
  ctx.lineWidth = Math.max(1, s * 0.16)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = MADEIRA_ESCURA
  ctx.stroke()
  // Pisos dos degraus: filete claro em cima de cada um.
  const w = (2 * s) / DEGRAUS
  ctx.strokeStyle = `rgba(255,220,160,${0.7 * luz})`
  ctx.lineWidth = Math.max(0.6, s * 0.08)
  ctx.beginPath()
  for (let i = 0; i < DEGRAUS; i++) {
    const y = -s + i * w + ctx.lineWidth
    ctx.moveTo(s - (i + 1) * w + 1, y)
    ctx.lineTo(s - i * w - 1, y)
  }
  ctx.stroke()
  ctx.restore()
}

/** Ponto do bicho onde o sangue nasce, em coordenadas da base (÷ q): cabeça no headshot, meio do corpo no resto. */
function pontoDoAcerto(i: Inimigo, j: Jogador, t: Tela, agora: number, cabeca: boolean): { x: number; y: number; z: number } | null {
  const horiz = horizonteDe(j, t)
  if (cabeca) {
    const c = projetarCabeca(i, j, t.rw, t.escalaV, t.focal, horiz, agora)
    if (c) return { x: c.x / t.q, y: c.y / t.q, z: c.z }
  }
  const ang = difAngulo(Math.atan2(i.y - j.y, i.x - j.x), j.ang)
  const perp = Math.hypot(i.x - j.x, i.y - j.y) * Math.cos(ang)
  if (perp <= 0.15) return null
  return {
    x: (t.rw / 2 + Math.tan(ang) * t.focal) / t.q,
    y: (horiz + (0.5 - altitude(i) - alturaCorpo(i.tipo) / 2) * t.escalaV / perp) / t.q,
    z: perp,
  }
}

/** Gotas em coordenadas da base: desenha sob scale(q) e consulta o z-buffer na coluna real. */
function desenharSangue(ctx: CanvasRenderingContext2D, gotas: GotaSangue[], t: Tela) {
  for (const g of gotas) {
    const col = Math.floor(g.x * t.q)
    if (col < 0 || col >= t.rw || g.y > RH || g.y < 0) continue
    if (t.zbuf[col] < g.z) continue
    const a = Math.min(1, (g.vida / g.vidaMax) * 1.6)
    ctx.fillStyle = `rgba(${150 + (g.tam * 20 | 0)},0,0,${a})`
    const tam = Math.max(1, g.tam)
    ctx.fillRect(g.x - tam / 2, g.y - tam / 2, tam, tam)
  }
}

function desenharOlho(ctx: CanvasRenderingContext2D, o: OlhoVoando, agora: number, rw: number) {
  const p = Math.min(1, (agora - o.inicio) / VOO_OLHO_MS)
  const ease = p * p * (3 - 2 * p)
  // Voa para o canto de baixo à esquerda, crescendo como se viesse na câmera.
  const alvoX = rw * 0.22, alvoY = RH * 0.78
  const x = o.x + (alvoX - o.x) * ease
  const y = o.y + (alvoY - o.y) * ease - Math.sin(p * Math.PI) * 30
  const r = Math.max(2, o.raio * 0.7) * (1 + ease * 4.5)
  const alfa = p < 0.85 ? 1 : (1 - p) / 0.15
  ctx.save()
  ctx.globalAlpha = alfa
  // Nervo: rabo vermelho que fica para trás, na direção da cabeça.
  const dx = o.x - x, dy = o.y - y
  const d = Math.hypot(dx, dy) || 1
  const cauda = Math.min(d, r * 3.2)
  ctx.strokeStyle = '#8b0d14'
  ctx.lineWidth = Math.max(1.5, r * 0.32)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + (dx / d) * cauda * 0.5 + Math.sin(agora / 40) * r * 0.5, y + (dy / d) * cauda * 0.5 + r * 0.6, x + (dx / d) * cauda, y + (dy / d) * cauda + r * 0.4)
  ctx.stroke()
  ctx.strokeStyle = '#d4232f'
  ctx.lineWidth = Math.max(1, r * 0.16)
  ctx.stroke()
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.75, '#ece6df')
  g.addColorStop(1, '#c9a9a2')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  // Veias.
  ctx.strokeStyle = 'rgba(200,30,40,0.7)'
  ctx.lineWidth = Math.max(0.6, r * 0.05)
  for (let k = 0; k < 4; k++) {
    const a = o.giro + k * 1.7
    ctx.beginPath()
    ctx.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95)
    ctx.lineTo(x + Math.cos(a + 0.3) * r * 0.55, y + Math.sin(a + 0.3) * r * 0.55)
    ctx.stroke()
  }
  const giro = o.giro + p * 5
  const ix = x + Math.cos(giro) * r * 0.32, iy = y + Math.sin(giro) * r * 0.32
  ctx.fillStyle = '#2f7fc1'
  ctx.beginPath(); ctx.arc(ix, iy, r * 0.45, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#0a0a0a'
  ctx.beginPath(); ctx.arc(ix, iy, r * 0.22, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath(); ctx.arc(ix - r * 0.12, iy - r * 0.12, r * 0.08, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function desenhar(ctx: CanvasRenderingContext2D, e: Estado, agora: number, andando: boolean, t: Tela, fotos: FotosProntas) {
  const RW = t.rw
  const TH = t.rh
  const zbuf = t.zbuf
  const j = e.jogador
  const mapa = e.arena.mapa

  // Olhar para cima desce o horizonte (y-shear): a mira fica sempre no meio.
  const horiz = horizonteDe(j, t)
  if (e.arena.ceu) {
    const ceu = ctx.createLinearGradient(0, horiz - TH, 0, horiz)
    ceu.addColorStop(0, '#16233f')
    ceu.addColorStop(1, e.arena.ceu)
    ctx.fillStyle = ceu
  } else ctx.fillStyle = e.arena.teto
  ctx.fillRect(0, 0, RW, Math.max(0, horiz))
  ctx.fillStyle = e.arena.piso
  ctx.fillRect(0, horiz, RW, TH - horiz)

  for (let x = 0; x < RW; x++) {
    const angRaio = j.ang + t.angulos[x]
    const r = lancarRaio(j.x, j.y, angRaio, mapa)
    const perp = Math.max(0.05, r.dist * t.correcoes[x])
    zbuf[x] = perp
    const h = t.escalaV / perp
    const base = COR_PAREDE[r.tipo] ?? COR_PAREDE[1]
    const posNaParede = r.lado === 0 ? j.y + r.dist * Math.sin(angRaio) : j.x + r.dist * Math.cos(angRaio)
    const frac = posNaParede - Math.floor(posNaParede)
    const junta = (frac * 4) % 1 < 0.06 ? 0.7 : 1
    const luz = Math.max(0.18, 1 - perp / 11) * (r.lado === 1 ? 0.72 : 1) * junta
    ctx.fillStyle = `rgb(${base[0] * luz | 0},${base[1] * luz | 0},${base[2] * luz | 0})`
    ctx.fillRect(x, horiz - h / 2, 1, h)
  }

  type Sprite = {
    x: number; y: number; emoji: string; escala: number; elevacao: number; flutua: boolean; brilho?: string
    foto?: HTMLCanvasElement; giro?: number
  }
  type Voador = { x: number; y: number; z: number; giro: number; desenho: 'escada' | 'caco' }
  const voadores: Voador[] = [
    ...e.escadas.map(s => ({ x: s.x, y: s.y, z: s.z, giro: s.giro, desenho: 'escada' as const })),
    ...e.cacos.map(c => ({ x: c.x, y: c.y, z: c.z, giro: c.giro, desenho: 'caco' as const })),
  ]
  const sprites: Sprite[] = [
    // Item no chão grande e com brilho: some no piso escuro sem isso.
    ...e.itens.map(it => ({ x: it.x, y: it.y, emoji: ITEM_EMOJI[it.tipo], escala: 0.5, elevacao: 0, flutua: true, brilho: it.tipo === 'cura' ? '#ffb347' : '#5ff0ff' })),
    ...e.projeteis.map(p => {
      const id = fotos.projetilPorTipo.get(p.tipo)
      const foto = id ? fotos.sprites.get(id) : undefined
      // Com foto: um pouco maior para ler o rosto, girando devagar.
      return { x: p.x, y: p.y, emoji: '🥚', escala: foto ? 0.26 : 0.18, elevacao: foto ? 0.38 : 0.42, flutua: false, foto, giro: agora / 450 + p.de }
    }),
    ...e.explosoes.filter(x => x.ate > agora).map(x => ({ x: x.x, y: x.y, emoji: '💥', escala: 1.2 * (0.6 + (x.ate - agora) / 700), elevacao: 0, flutua: false })),
  ]
  const objetos = [...e.inimigos, ...e.quedas, ...sprites, ...voadores]
    .map(obj => {
      const ang = difAngulo(Math.atan2(obj.y - j.y, obj.x - j.x), j.ang)
      const perp = Math.hypot(obj.x - j.x, obj.y - j.y) * Math.cos(ang)
      return { obj, ang, perp }
    })
    .filter(({ ang, perp }) => Math.abs(ang) < t.meioFov + 0.65 && perp > 0.15)
    .sort((a, b) => b.perp - a.perp)

  for (const { obj, ang, perp } of objetos) {
    if ('inicio' in obj) {
      desenharQueda(ctx, obj, j, agora, RW, TH, t.focal, zbuf, horiz, t.escalaV)
      continue
    }
    if ('desenho' in obj) {
      const p = projetarPonto(obj.x, obj.y, obj.z, j, t)
      if (!p) continue
      const s = (TAM_ESCADA * (obj.desenho === 'caco' ? 0.7 : 1) * t.escalaV) / p.perp
      if (s < 0.5) continue
      ctx.save()
      if (recortarPeloZbuf(ctx, p.x - s * 1.5, p.x + s * 1.5, p.perp, t)) {
        const luz = Math.max(0.35, 1 - p.perp / 12)
        if (obj.desenho === 'escada') desenharEscadinha(ctx, p.x, p.y, s, obj.giro, luz)
        else {
          ctx.translate(p.x, p.y)
          ctx.rotate(obj.giro)
          ctx.fillStyle = MADEIRA
          ctx.fillRect(-s * 1.6, -s * 0.6, s * 3.2, s * 1.2)
          ctx.strokeStyle = MADEIRA_ESCURA
          ctx.lineWidth = Math.max(0.8, s * 0.3)
          ctx.strokeRect(-s * 1.6, -s * 0.6, s * 3.2, s * 1.2)
        }
      }
      ctx.restore()
      continue
    }
    if ('vida' in obj) {
      const atingido = intensidadeAcerto(e.acertos.get(obj.id), agora)
      const idFoto = fotos.porTipo.get(obj.tipo) ?? fotoDoInimigo(obj.id, obj.tipo, fotos.lista)
      const sprite = idFoto ? fotos.sprites.get(idFoto) : undefined
      desenharInimigo(ctx, obj, j, agora, RW, TH, t.focal, zbuf, horiz, atingido, t.escalaV)
      const cabeca = sprite ? projetarCabeca(obj, j, RW, t.escalaV, t.focal, horiz, agora) : null
      if (cabeca && sprite) desenharFotoNaCabeca(ctx, cabeca, RW, zbuf, atingido, sprite)
      continue
    }
    const alturaParede = t.escalaV / perp
    const tam = alturaParede * obj.escala
    const cx = RW / 2 + Math.tan(ang) * t.focal
    const topo = horiz + alturaParede / 2 - tam - obj.elevacao * alturaParede + (obj.flutua ? Math.sin(agora / 200 + obj.x) * Math.min(4 * t.q, tam / 8) : 0)
    if (obj.foto) {
      ctx.save()
      if (recortarPeloZbuf(ctx, cx - tam / 2, cx + tam / 2, perp, t)) {
        ctx.translate(cx, topo + tam / 2)
        ctx.rotate(obj.giro ?? 0)
        ctx.drawImage(obj.foto, -tam / 2, -tam / 2, tam, tam)
      }
      ctx.restore()
      continue
    }
    const img = emojiSprite(obj.emoji, t.q >= 2 ? 64 : 32, obj.brilho)
    if (!img) continue
    const x0 = Math.max(0, Math.floor(cx - tam / 2))
    const x1 = Math.min(RW - 1, Math.ceil(cx + tam / 2))
    // Desenha em faixas contínuas visíveis (atrás da parede fica cortado pelo z-buffer).
    let inicio = -1
    for (let x = x0; x <= x1 + 1; x++) {
      const visivel = x <= x1 && zbuf[x] > perp
      if (visivel && inicio < 0) inicio = x
      if (!visivel && inicio >= 0) {
        const sx = ((inicio - (cx - tam / 2)) / tam) * img.width
        const sw = ((x - inicio) / tam) * img.width
        ctx.drawImage(img, sx, 0, sw, img.height, inicio, topo, x - inicio, tam)
        inicio = -1
      }
    }
  }

  // Daqui para baixo: coordenadas da base (largura RW / q, altura RH). Tudo cresce com q.
  ctx.save()
  ctx.scale(t.q, t.q)
  {
  const RW = t.rw / t.q
  desenharSangue(ctx, e.sangue, t)

  // Mira: contorno escuro (lê no céu claro) e traço claro (lê na parede escura).
  // Vermelha quando a arma na mão alcança um bicho na linha de tiro.
  const armaMira = ARMAS[e.arsenal.atual]
  const naLinha = atirar(j, e.inimigos, mapa, armaMira.alcance, armaMira.raio).acertou !== null
  const mx0 = RW / 2, my0 = RH / 2
  const tracos: [number, number, number, number][] = [
    [mx0 - 9, my0, mx0 - 3, my0], [mx0 + 3, my0, mx0 + 9, my0],
    [mx0, my0 - 9, mx0, my0 - 3], [mx0, my0 + 3, mx0, my0 + 9],
  ]
  ctx.lineCap = 'round'
  for (const [cor, larg] of [['rgba(0,0,0,0.85)', 4], [naLinha ? '#ff3b30' : '#ffffff', 2]] as const) {
    ctx.strokeStyle = cor
    ctx.lineWidth = larg
    ctx.beginPath()
    for (const [x1, y1, x2, y2] of tracos) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2) }
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(0,0,0,0.85)'
  ctx.beginPath(); ctx.arc(mx0, my0, 2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = naLinha ? '#ff3b30' : '#ffffff'
  ctx.beginPath(); ctx.arc(mx0, my0, 1, 0, Math.PI * 2); ctx.fill()
  ctx.lineCap = 'butt'

  const duracaoGolpe = e.ataque === 'soco' ? 260 : Math.min(ARMAS[e.ataque].intervalo, 180)
  const golpe = Math.min(1, (agora - e.ataqueEm) / duracaoGolpe)
  const piscando = invulneravel(e.protegidoAte, agora) && Math.floor(agora / 120) % 2 === 0
  if (!emRespawn(e.voltaEm, agora) && !piscando) {
    desenharArmaNaMao(ctx, golpe < 1 ? e.ataque : e.arsenal.atual, RW, RH, {
      golpe, maoDireita: e.golpes % 2 === 1, balanco: andando ? Math.sin(agora / 110) * 3 : 0, agora,
    })
  }

  for (const o of e.olhos) desenharOlho(ctx, o, agora, RW)

  // Minimapa
  const c = 3
  const mx = RW - mapa[0].length * c - 4
  const my = 4
  ctx.globalAlpha = 0.75
  for (let y = 0; y < mapa.length; y++) {
    for (let x = 0; x < mapa[0].length; x++) {
      ctx.fillStyle = mapa[y][x] ? '#777' : '#111'
      ctx.fillRect(mx + x * c, my + y * c, c, c)
    }
  }
  ctx.fillStyle = '#ef4444'
  for (const i of e.inimigos) ctx.fillRect(mx + i.x * c - 1, my + i.y * c - 1, 2, 2)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(mx + j.x * c - 1.5, my + j.y * c - 1.5, 3, 3)
  ctx.globalAlpha = 1

  if (e.danoAte > agora) {
    ctx.fillStyle = `rgba(239,68,68,${0.35 * (e.danoAte - agora) / 300})`
    ctx.fillRect(0, 0, RW, RH)
  }

  if (e.vinhetaAte > agora) {
    const k = (e.vinhetaAte - agora) / 500
    const v = ctx.createRadialGradient(RW / 2, RH / 2, RH * 0.25, RW / 2, RH / 2, Math.max(RW, RH) * 0.7)
    v.addColorStop(0, 'rgba(150,0,0,0)')
    v.addColorStop(1, `rgba(150,0,0,${0.65 * k})`)
    ctx.fillStyle = v
    ctx.fillRect(0, 0, RW, RH)
  }
  if (e.respingoAte > agora) {
    ctx.fillStyle = `rgba(120,0,0,${0.55 * Math.min(1, (e.respingoAte - agora) / 400)})`
    for (const r of e.respingos) { ctx.beginPath(); ctx.arc(r.x * RW, r.y, r.r, 0, Math.PI * 2); ctx.fill() }
  }
  if (e.popup && e.popup.ate > agora) {
    const resta = (e.popup.ate - agora) / 700
    ctx.save()
    ctx.globalAlpha = Math.min(1, resta * 2)
    ctx.font = 'bold 15px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = 3
    ctx.strokeStyle = '#000'
    const y = RH / 2 - 18 - (1 - resta) * 8
    ctx.strokeText(e.popup.texto, RW / 2, y)
    ctx.fillStyle = e.popup.cor
    ctx.fillText(e.popup.texto, RW / 2, y)
    ctx.restore()
  }

  if (e.avisoAte > agora) {
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 22px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(e.aviso, RW / 2, RH / 2 - 30)
  }
  }
  ctx.restore()
}

/**
 * Vida no topo: barra larga com a cor do perigo e o número ao lado. O rastro branco
 * mostra a perda do último dano e encolhe atrás da barra. Abaixo de 30%, pisca.
 */
function BarraVida({ vida, max, largura }: { vida: number; max: number; largura: number }) {
  const pct = Math.max(0, Math.min(1, max ? vida / max : 0))
  const cor = pct > 0.6 ? '#34c759' : pct > 0.3 ? '#ffcc00' : '#ff3b30'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} role="meter" aria-label="Vida" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.ceil(vida)}>
      <span style={{ fontSize: 16, color: cor }}>✚</span>
      <div style={{
        position: 'relative', width: largura, height: 12, borderRadius: 6, background: 'rgba(0,0,0,0.7)',
        border: '2px solid rgba(0,0,0,0.9)', boxShadow: '0 0 0 1px rgba(255,255,255,0.25)', overflow: 'hidden',
        animation: pct <= 0.3 ? 'cacada-vida-pisca 0.9s ease-in-out infinite' : undefined,
      }}>
        <div style={{ position: 'absolute', inset: 0, width: `${pct * 100}%`, background: '#ffffff', transition: 'width 600ms ease-out 180ms' }} />
        <div style={{ position: 'absolute', inset: 0, width: `${pct * 100}%`, background: cor, transition: 'width 90ms linear' }} />
      </div>
      <span style={{ fontSize: 16, color: cor, minWidth: 34 }}>{Math.ceil(vida)}</span>
      <style>{'@keyframes cacada-vida-pisca { 0%, 100% { opacity: 1 } 50% { opacity: 0.45 } }'}</style>
    </div>
  )
}

export default function CacadaGame({ midia, monstros, efeitos, onConfig, onInicio }: {
  midia: Midia
  monstros: ConfigsMonstros
  efeitos: ConfigEfeitos
  onConfig: () => void
  onInicio: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const estadoRef = useRef<Estado | null>(null)
  const etapaRef = useRef<Etapa>('menu')
  const entradaRef = useRef({ jx: 0, jy: 0, giro: 0, incl: 0, tiro: false, pulso: false, poder: false, teclas: new Set<string>() })
  // Toque na direita: arrastar mira; toque curto e parado atira.
  const ponteiros = useRef<{ mover: number | null; mirar: number | null; x: number; y: number; inicioEm: number; arrasto: number }>({
    mover: null, mirar: null, x: 0, y: 0, inicioEm: 0, arrasto: 0,
  })
  const registradoRef = useRef(false)
  const finalizarRef = useRef<() => void>(() => {})
  const hudRef = useRef<Hud | null>(null)
  const [sfx] = useState<ArcadeSfx>(createSfx)
  const [vozes] = useState(criarVozes)
  const fotosRef = useRef<FotosProntas>({ sprites: new Map(), lista: [], porTipo: new Map(), projetilPorTipo: new Map() })
  const monstrosRef = useRef<Map<TipoInimigo, MidiaMonstro>>(new Map())
  const efeitosRef = useRef(efeitos)
  useEffect(() => { efeitosRef.current = efeitos }, [efeitos])
  // Contagem de sons soltos tocando agora. Fica fora do Estado: o onended chega depois de reiniciar.
  const sonsRef = useRef({ vivos: 0, mortes: 0 })
  useEffect(() => {
    const porMonstro = new Map<TipoInimigo, MidiaMonstro>()
    for (const t of Object.keys(STATS_INIMIGO) as TipoInimigo[]) porMonstro.set(t, midiaDoMonstro(t, monstros, midia))
    monstrosRef.current = porMonstro
    let ativo = true
    void prepararFotos(midia.fotos).then(sprites => {
      if (!ativo) return
      // Foto do tipo vale para todos daquele tipo, chefes inclusive.
      const porTipo = new Map<TipoInimigo, string>()
      for (const [t, m] of porMonstro) if (m.foto && sprites.has(m.foto.id)) porTipo.set(t, m.foto.id)
      const projetilPorTipo = new Map<TipoInimigo, string>()
      for (const t of TIPOS_ATIRADORES) {
        const id = monstros[t]?.projetilFotoId
        if (id && sprites.has(id)) projetilPorTipo.set(t, id)
      }
      fotosRef.current = { sprites, lista: midia.fotos.filter(f => sprites.has(f.id)), porTipo, projetilPorTipo }
    })
    return () => { ativo = false }
  }, [midia, monstros])

  const [etapa, setEtapa] = useState<Etapa>('menu')
  const [nivel, setNivel] = useState<NivelDificuldade>(lerDificuldade)
  const [hud, setHud] = useState<Hud>(HUD_INICIAL)
  const [recorde, setRecorde] = useState<Recorde | null>(lerRecorde)
  const [novoRecorde, setNovoRecorde] = useState(false)
  const [partida, setPartida] = useState({ id: 0, pontos: 0, andar: 1, onda: 1 })
  // O knob anda por estilo direto: setState a cada pointermove re-renderiza o jogo e engasga o polegar.
  const knobRef = useRef<HTMLDivElement>(null)
  const [origemManche, setOrigemManche] = useState<{ x: number; y: number } | null>(null)

  // Celular deitado: jogo em tela cheia, controles por cima da cena.
  const [janela, setJanela] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const medir = () => setJanela({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', medir)
    window.addEventListener('orientationchange', medir)
    return () => {
      window.removeEventListener('resize', medir)
      window.removeEventListener('orientationchange', medir)
    }
  }, [])
  const toque = useMemo(() => window.matchMedia?.('(pointer: coarse)').matches ?? false, [])
  const [emTelaCheia, setEmTelaCheia] = useState(false)
  // PC em tela cheia usa o layout de tela inteira; o mouse trava o ponteiro em vez do manche.
  const deitado = (toque && janela.w > janela.h) || (!toque && emTelaCheia)
  // Altura do canvas na tela (css): tela inteira deitado; em pé, o mesmo limite do maxWidth do layout.
  const alturaCss = deitado ? janela.h : Math.max(0, Math.min(janela.w, 600, ((janela.h - 200) * 4) / 3)) * 3 / 4
  const qualidadeIdeal = escolherQualidade(deitado ? janela.w : alturaCss * 4 / 3, alturaCss, window.devicePixelRatio || 1)
  // Teto do guarda de desempenho: só desce durante a partida; volta ao ideal na próxima.
  const [tetoQualidade, setTetoQualidade] = useState(Infinity)
  const qualidade = Math.min(qualidadeIdeal, tetoQualidade)
  const larguraBase = deitado ? larguraParaTela(janela.w, janela.h) : RW
  const tela = useMemo(() => criarTela(larguraBase, qualidade), [larguraBase, qualidade])
  const telaRef = useRef(tela)
  useEffect(() => { telaRef.current = tela }, [tela])
  useEffect(() => {
    const mudou = () => setEmTelaCheia(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', mudou)
    return () => {
      document.removeEventListener('fullscreenchange', mudou)
      try { screen.orientation?.unlock?.() } catch { /* sem trava */ }
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  // Android aceita trava de paisagem em tela cheia. iPhone não: falha calada.
  const telaCheia = () => {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
    const pedir = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el)
    Promise.resolve(pedir?.())
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape'))
      .catch(() => {})
  }
  const podeTelaCheia = typeof document.documentElement.requestFullscreen === 'function'

  const mudarEtapa = (e: Etapa) => {
    entradaRef.current = { jx: 0, jy: 0, giro: 0, incl: 0, tiro: false, pulso: false, poder: false, teclas: new Set() }
    ponteiros.current = { mover: null, mirar: null, x: 0, y: 0, inicioEm: 0, arrasto: 0 }
    setOrigemManche(null)
    etapaRef.current = e
    setEtapa(e)
  }

  useEffect(() => () => { vozes.parar(); sfx.dispose() }, [sfx, vozes])

  const [volume, setVolume] = useState(() => lerVolume(CHAVE_VOLUME, 0.6))
  useEffect(() => { sfx.setVolumeMusica(volume) }, [sfx, volume])
  const mudarVolume = (v: number) => {
    setVolume(v)
    try { localStorage.setItem(CHAVE_VOLUME, String(v)) } catch { /* sem storage */ }
  }
  const [volumeVozes, setVolumeVozes] = useState(() => lerVolume(CHAVE_VOLUME_VOZES, 1))
  const volumeVozesRef = useRef(volumeVozes)
  useEffect(() => { volumeVozesRef.current = volumeVozes }, [volumeVozes])
  const mudarVolumeVozes = (v: number) => {
    setVolumeVozes(v)
    try { localStorage.setItem(CHAVE_VOLUME_VOZES, String(v)) } catch { /* sem storage */ }
  }
  const [falas, setFalas] = useState(lerFalas)
  const falasRef = useRef(falas)
  useEffect(() => { falasRef.current = falas }, [falas])
  const mudarFalas = (ligadas: boolean) => {
    setFalas(ligadas)
    falasRef.current = ligadas
    if (!ligadas) vozes.parar()
    try { localStorage.setItem(CHAVE_FALAS, ligadas ? 'ligadas' : 'desligadas') } catch { /* sem storage */ }
  }
  const somMonstroLiberado = () => somDeMonstroLiberado({ falas: falasRef.current, mudo: sfx.mudo(), volume: volumeVozesRef.current })
  // Música acompanha a etapa: toca no jogo, segura na pausa, para fora dele.
  useEffect(() => {
    if (etapa === 'jogando') {
      sfx.musicaCacada.tocar()
      sfx.musicaCacada.retomar()
    } else if (etapa === 'pausado') sfx.musicaCacada.pausar()
    else sfx.musicaCacada.parar()
    if (etapa !== 'jogando') vozes.parar()
  }, [sfx, vozes, etapa])

  const [nomeJogador, setNomeJogador] = useState(lerNomeLocal)
  const [pedindoNome, setPedindoNome] = useState<'cheia' | 'janela' | 'trocar' | null>(null)
  const semNomeRef = useRef(false)
  // Tela cheia sai no mesmo clique (o navegador só aceita dentro do gesto).
  const comecar = (cheia: boolean) => {
    if (cheia) telaCheia()
    iniciar()
  }
  const jogar = (cheia: boolean) => {
    if (!nomeJogador && !semNomeRef.current) { setPedindoNome(cheia ? 'cheia' : 'janela'); return }
    comecar(cheia)
  }

  const iniciar = () => {
    try { localStorage.setItem(CHAVE_DIFICULDADE, nivel) } catch { /* sem storage */ }
    estadoRef.current = novoEstado(nivel)
    // Só no demo: o teste de navegador lê o estado (vida dos bichos, mira).
    if (modoDemo) (window as unknown as { __vaniEstado?: Estado }).__vaniEstado = estadoRef.current
    registradoRef.current = false
    setTetoQualidade(Infinity)
    dicaOlhoRef.current = false
    hudRef.current = null
    setNovoRecorde(false)
    sfx.start()
    const ctx = sfx.contexto()
    if (ctx) vozes.preparar(ctx, midia.audios)
    mudarEtapa('jogando')
  }

  const registrar = (e: Estado) => {
    if (registradoRef.current) return
    registradoRef.current = true
    const fase = faseDaOnda(e.onda)
    const vigente = gravarRecorde({ score: e.score, onda: fase.ondaNoAndar, andar: fase.andarGlobal + 1, nivel })
    // Antes de qualquer tela: se o app fechar agora, a pontuação espera na página inicial.
    gravarPendente({ pontos: e.score, andar: fase.andarGlobal + 1, onda: fase.ondaNoAndar, dificuldade: nivel, em: Date.now() })
    setPartida(p => ({ id: p.id + 1, pontos: e.score, andar: fase.andarGlobal + 1, onda: fase.ondaNoAndar }))
    setRecorde(vigente)
    setNovoRecorde(e.score > 0 && vigente.score === e.score)
  }
  useEffect(() => {
    finalizarRef.current = () => {
      const e = estadoRef.current
      if (e && (etapaRef.current === 'jogando' || etapaRef.current === 'pausado')) registrar(e)
    }
  })
  useEffect(() => () => finalizarRef.current(), [])

  const encerrar = (e: Estado) => {
    mudarEtapa('fim')
    sfx.over()
    registrar(e)
  }
  const abrirConfig = () => {
    finalizarRef.current()
    onConfig()
  }

  const publicarHud = (e: Estado, agora: number, cfg: ConfigDificuldade) => {
    const fase = faseDaOnda(e.onda)
    const h: Hud = {
      score: e.score, vida: Math.max(0, e.jogador.vida), vidaMax: cfg.vidaJogador, onda: fase.ondaNoAndar, andar: fase.andarGlobal + 1,
      restam: e.inimigos.length, arsenal: e.arsenal, vidas: e.vidas,
      respawn: e.voltaEm !== null ? contagemRespawn(e.voltaEm, agora) : 0,
      protegido: invulneravel(e.protegidoAte, agora),
      cargaPoder: Math.floor(cargaPoder(e.poderUsadoEm, agora) * 50) / 50,
      chefes: chefesNaBarra(e.inimigos).map(c => ({ ...c, atingido: (e.acertos.get(c.id) ?? 0) > agora })),
    }
    const ant = hudRef.current
    const chave = (x: Hud) => JSON.stringify({ ...x, arsenal: 0 })
    if (!ant || ant.arsenal !== h.arsenal || chave(ant) !== chave(h)) {
      hudRef.current = h
      setHud(h)
    }
  }

  const sangrar = (e: Estado, alvo: Inimigo, t: Tela, agora: number, qtd: number, grande: boolean) => {
    const p = pontoDoAcerto(alvo, e.jogador, t, agora, grande)
    if (p) e.sangue = adicionarSangue(e.sangue, gerarSangue(p.x, p.y, p.z, qtd, grande, Math.random))
  }

  const respingar = (e: Estado, agora: number) => {
    e.respingoAte = agora + 900
    e.respingos = Array.from({ length: 7 }, () => {
      const esquerda = Math.random() < 0.5
      return { x: esquerda ? Math.random() * 0.12 : 1 - Math.random() * 0.12, y: Math.random() * RH, r: 3 + Math.random() * 7 }
    })
  }

  const abater = (e: Estado, alvo: Inimigo, cfg: ConfigDificuldade, headshot: boolean) => {
    const mapa = e.arena.mapa
    e.inimigos = e.inimigos.filter(i => i.id !== alvo.id)
    e.acertos.delete(alvo.id)
    e.ultimoSomVivo.delete(alvo.id)
    // Velhinha não some: rola a escadinha. O som de morte abaixo toca no começo da cena.
    if (alvo.tipo === 'velhinha') e.quedas.push({ x: alvo.x, y: alvo.y, ang: rumoDaQueda(alvo, e.jogador, mapa), inicio: e.tempo })
    const somMorte = monstrosRef.current.get(alvo.tipo)?.somMorte
    if (somMorte && somMonstroLiberado() && sonsRef.current.mortes < MAX_SONS_MORTE) {
      const ang = difAngulo(Math.atan2(alvo.y - e.jogador.y, alvo.x - e.jogador.x), e.jogador.ang)
      const dist = Math.hypot(alvo.x - e.jogador.x, alvo.y - e.jogador.y)
      if (vozes.tocarSom(somMorte.id, dist, ang, volumeVozesRef.current, ALCANCE_SOM_MORTE, () => { sonsRef.current.mortes -= 1 })) {
        sonsRef.current.mortes += 1
      }
    }
    e.score += pontosDoAbate(alvo.tipo, cfg, headshot)
    sfx.skull()
    const chance = Math.random()
    const tipo = ehChefe(alvo.tipo) || chance < 0.32 ? armaAleatoria()
      : chance < 0.32 + CHANCE_COXINHA ? 'cura' : null
    if (tipo) {
      e.itens.push({ tipo, ...posicaoDoDrop(e.jogador, alvo, mapa) })
      if (e.itens.length > 20) e.itens.shift()
    }
  }

  /** Efeito sonoro de jogo: obedece ao mudo geral, não ao botão das falas dos monstros. */
  const somArrancaOlho = () => {
    if (sfx.mudo()) return
    const id = efeitosRef.current.arrancaOlho
    if (id && vozes.tocarSom(id, 0, 0, 1, 1, () => {})) return
    sfx.arrancaOlho()
  }

  const usarArrancaOlho = (e: Estado, agora: number, t: Tela, cfg: ConfigDificuldade, mapa: number[][]) => {
    if (!poderPronto(e.poderUsadoEm, agora)) return
    const id = alvoArrancaOlho(e.jogador, e.inimigos, mapa)
    const alvo = id === null ? undefined : e.inimigos.find(i => i.id === id)
    if (!alvo) {
      e.popup = { texto: 'Sem alvo', cor: '#ffffff', ate: agora + 700 }
      return
    }
    e.poderUsadoEm = agora
    // Olho voa em coordenadas da base, como o sangue.
    const cabeca = projetarCabeca(alvo, e.jogador, t.rw, t.escalaV, t.focal, horizonteDe(e.jogador, t), agora)
    const origem = cabeca ? { x: cabeca.x / t.q, y: cabeca.y / t.q } : pontoDoAcerto(alvo, e.jogador, t, agora, false)
    if (origem) {
      e.olhos.push({ x: origem.x, y: origem.y, raio: cabeca ? Math.min(14, cabeca.raio / t.q) : 5, inicio: agora, giro: Math.random() * Math.PI * 2 })
    }
    sangrar(e, alvo, t, agora, 90, true)
    e.vinhetaAte = agora + 500
    e.acertos.set(alvo.id, agora + PISCAR_ACERTO_MS * 2)
    somArrancaOlho()
    const r = aplicarArrancaOlho(alvo, alvo.vidaMax ?? alvo.vida)
    if (r.morreu) abater(e, alvo, cfg, false)
    else alvo.vida = r.vida
  }

  /** Quadro da contagem: a cena fica parada, só o sangue e o olho terminam. */
  const quadroParado = (e: Estado, agora: number, cfg: ConfigDificuldade) => {
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) desenhar(ctx, e, agora, false, telaRef.current, fotosRef.current)
    publicarHud(e, agora, cfg)
  }

  const voltarAoJogo = (e: Estado, agora: number, cfg: ConfigDificuldade) => {
    e.voltaEm = null
    e.jogador = { ...e.jogador, x: INICIO.x, y: INICIO.y, ang: INICIO.ang, pitch: 0, vida: cfg.vidaJogador }
    e.inimigos = afastarDoInicio(e.inimigos, INICIO, e.arena.mapa)
    e.projeteis = []
    e.celulaJogador = -1
    e.protegidoAte = agora + INVULNERAVEL_MS
    e.danoAte = 0
  }

  useEffect(() => {
    if (etapa !== 'jogando') return
    const cfg = comBonusCelular(DIFICULDADES[nivel], toque)
    let raf = 0
    let ultimo = performance.now()
    // Guarda de desempenho: média dos quadros a cada ~2 s; lento desce a qualidade um passo.
    let janelaMs = 0
    let quadros = 0

    const quadro = (instante: number) => {
      const e = estadoRef.current
      if (!e || etapaRef.current !== 'jogando') return
      const bruto = instante - ultimo
      const dt = Math.min(0.05, bruto / 1000)
      ultimo = instante
      // Salto enorme (aba em segundo plano, GC) não é o custo do quadro.
      if (bruto > 0 && bruto < 250) {
        janelaMs += bruto
        quadros += 1
        if (janelaMs >= 2000) {
          const media = janelaMs / quadros
          const atual = telaRef.current.q
          const nova = ajustarQualidade(atual, media)
          if (modoDemo) (window as unknown as { __vaniQualidade?: unknown }).__vaniQualidade = { q: atual, mediaMs: Math.round(media * 10) / 10, rw: telaRef.current.rw, rh: telaRef.current.rh }
          if (nova !== atual) setTetoQualidade(nova)
          janelaMs = 0
          quadros = 0
        }
      }
      e.tempo += dt * 1000
      const agora = e.tempo
      const mapa = e.arena.mapa

      const ent = entradaRef.current
      const t = ent.teclas
      const tl = telaRef.current
      e.sangue = atualizarSangue(e.sangue, dt)
      if (e.olhos.length) e.olhos = e.olhos.filter(o => agora - o.inicio < VOO_OLHO_MS)
      if (e.quedas.length) e.quedas = e.quedas.filter(q => quedaAtiva(q.inicio, agora))

      // Caiu: tudo congela até a contagem acabar. A pausa congela a contagem junto (tempo de jogo).
      if (e.voltaEm !== null) {
        ent.giro = 0; ent.incl = 0; ent.pulso = false; ent.poder = false
        if (emRespawn(e.voltaEm, agora)) {
          quadroParado(e, agora, cfg)
          raf = requestAnimationFrame(quadro)
          return
        }
        voltarAoJogo(e, agora, cfg)
      }

      const frente = (t.has('w') || t.has('arrowup') ? 1 : 0) - (t.has('s') || t.has('arrowdown') ? 1 : 0) - ent.jy
      const lado = Number(t.has('d')) - Number(t.has('a')) + ent.jx
      const giro = Number(t.has('arrowright')) - Number(t.has('arrowleft'))
      const escala = VEL_JOGADOR * dt / Math.max(1, Math.hypot(frente, lado))
      const anterior = e.jogador
      e.jogador = andar(anterior, frente * escala, giro * VEL_GIRO * dt + ent.giro, lado * escala, mapa)
      const deslocamento = Math.hypot(e.jogador.x - anterior.x, e.jogador.y - anterior.y)
      e.distanciaPasso += deslocamento
      if (e.distanciaPasso >= 0.67) {
        e.distanciaPasso -= 0.67
        sfx.passo()
      }
      const inclTeclas = (Number(t.has('r')) - Number(t.has('f'))) * VEL_INCLINAR * dt
      e.jogador = inclinar(e.jogador, ent.incl + inclTeclas)
      ent.giro = 0
      ent.incl = 0
      const atacou = ent.tiro || ent.pulso || t.has(' ')
      ent.pulso = false
      if (atacou && agora >= e.proximoTiroEm) {
        const arma = e.arsenal.atual
        const equipamento = ARMAS[arma]
        e.ataque = arma
        e.ataqueEm = agora
        e.golpes += 1
        e.proximoTiroEm = agora + equipamento.intervalo
        e.arsenal = gastar(e.arsenal)
        sfx.tiro(arma)
        const { acertou } = arma === 'escada' ? { acertou: null } : atirar(e.jogador, e.inimigos, mapa, equipamento.alcance, equipamento.raio)
        if (arma === 'escada') e.escadas.push(lancarEscada(e.jogador))
        if (acertou !== null) {
          const alvo = e.inimigos.find(i => i.id === acertou)!
          const cabeca = projetarCabeca(alvo, e.jogador, tl.rw, tl.escalaV, tl.focal, horizonteDe(e.jogador, tl), agora)
          const headshot = ehHeadshot(cabeca, tl.rw / 2, tl.rh / 2)
          const dano = danoDoAcerto(equipamento.dano, headshot)
          alvo.vida -= dano
          e.acertos.set(alvo.id, agora + PISCAR_ACERTO_MS)
          sangrar(e, alvo, tl, agora, qtdSangue(dano, headshot), headshot)
          if (headshot) e.popup = { texto: 'HEADSHOT!', cor: '#ffd23f', ate: agora + 700 }
          if (alvo.vida <= 0) {
            abater(e, alvo, cfg, headshot)
            if (headshot && Math.hypot(alvo.x - e.jogador.x, alvo.y - e.jogador.y) < 2) respingar(e, agora)
          }
        }
      }

      if (ent.poder) {
        ent.poder = false
        usarArrancaOlho(e, agora, tl, cfg, mapa)
      }

      const celula = Math.floor(e.jogador.y) * mapa[0].length + Math.floor(e.jogador.x)
      if (celula !== e.celulaJogador) {
        e.celulaJogador = celula
        e.rotas = rotasAte(e.jogador, mapa)
      }
      if (e.escadas.length) {
        const voo = atualizarEscadas(e.escadas, e.inimigos, mapa, dt)
        e.escadas = voo.escadas
        for (const q of voo.quebras) e.cacos.push(...quebrarEscada(q, Math.random))
        if (voo.quebras.length) sfx.hit()
        for (const a of voo.acertos) {
          const alvo = e.inimigos.find(i => i.id === a.id)
          if (!alvo) continue
          // Headshot pela posição da escada na tela, com a mesma regra da mira.
          const ponto = projetarPonto(a.x, a.y, a.z, e.jogador, tl)
          const cabeca = ponto ? projetarCabeca(alvo, e.jogador, tl.rw, tl.escalaV, tl.focal, horizonteDe(e.jogador, tl), agora) : null
          const headshot = !!ponto && ehHeadshot(cabeca, ponto.x, ponto.y)
          const danoEscada = danoDoAcerto(DANO_ESCADA, headshot)
          alvo.vida -= danoEscada
          e.acertos.set(alvo.id, agora + PISCAR_ACERTO_MS)
          sangrar(e, alvo, tl, agora, qtdSangue(danoEscada, headshot), headshot)
          if (headshot) e.popup = { texto: 'HEADSHOT!', cor: '#ffd23f', ate: agora + 700 }
          e.cacos.push(...quebrarEscada(a, Math.random))
          sfx.hit()
          if (alvo.vida <= 0) abater(e, alvo, cfg, headshot)
          else Object.assign(alvo, empurrar(alvo, a.dirX, a.dirY, EMPURRAO_ESCADA, mapa))
        }
      }
      if (e.cacos.length) e.cacos = atualizarCacos(e.cacos, dt, mapa)

      const mov = moverInimigos(e.inimigos, e.jogador, cfg, dt, agora, mapa, e.rotas)
      e.inimigos = mov.inimigos.concat(mov.invocados)
      e.projeteis.push(...mov.disparos)
      for (const x of mov.explosoes) e.explosoes.push({ x: x.x, y: x.y, ate: agora + 350 })
      if (mov.explosoes.length) { e.explosoes = e.explosoes.filter(x => x.ate > agora); sfx.hit() }
      const tiros = avancarProjeteis(e.projeteis, e.jogador, dt, mapa)
      e.projeteis = tiros.projeteis
      const dano = invulneravel(e.protegidoAte, agora) ? 0 : mov.dano + tiros.dano
      if (dano > 0) {
        e.jogador = { ...e.jogador, vida: e.jogador.vida - dano }
        e.danoAte = agora + 300
        if (agora >= e.proximaDorEm) {
          e.proximaDorEm = agora + 420
          sfx.dor()
        }
      }

      // Som do monstro configurado: repete no intervalo dele enquanto está perto.
      if (somMonstroLiberado()) {
        const candidatos: { id: number; dist: number; som: string; ang: number }[] = []
        for (const i of e.inimigos) {
          const m = monstrosRef.current.get(i.tipo)
          if (!m?.somVivo) continue
          if (!somVivoDevido(i, e.jogador, e.ultimoSomVivo.get(i.id), m.intervaloMs, agora)) continue
          candidatos.push({
            id: i.id, som: m.somVivo.id,
            dist: Math.hypot(i.x - e.jogador.x, i.y - e.jogador.y),
            ang: difAngulo(Math.atan2(i.y - e.jogador.y, i.x - e.jogador.x), e.jogador.ang),
          })
        }
        for (const id of escolherSonsVivos(candidatos, sonsRef.current.vivos, MAX_SONS_VIVOS)) {
          const c = candidatos.find(k => k.id === id)!
          if (vozes.tocarSom(c.som, c.dist, c.ang, volumeVozesRef.current, DIST_SOM_VIVO, () => { sonsRef.current.vivos -= 1 })) {
            sonsRef.current.vivos += 1
            e.ultimoSomVivo.set(id, agora)
          }
        }
      }

      // Fala: o bicho mais perto que ainda não falou nesta onda, um por vez.
      // Quem tem som próprio de vivo fica fora: senão fala duas vezes.
      if (vozes.temClipes() && !vozes.ocupada() && somMonstroLiberado()) {
        const falantes = e.inimigos.filter(i => !monstrosRef.current.get(i.tipo)?.somVivo)
        const quem = quemFala(falantes, e.jogador, e.falados, agora, e.ultimaFalaEm)
        if (quem !== null) {
          const b = e.inimigos.find(i => i.id === quem)!
          const ang = difAngulo(Math.atan2(b.y - e.jogador.y, b.x - e.jogador.x), e.jogador.ang)
          if (vozes.falar(quem, Math.hypot(b.x - e.jogador.x, b.y - e.jogador.y), ang, volumeVozesRef.current)) {
            e.falados.add(quem)
            e.ultimaFalaEm = agora
          }
        }
      }

      e.itens = e.itens.filter(it => {
        if (Math.hypot(it.x - e.jogador.x, it.y - e.jogador.y) > 0.5) return true
        if (it.tipo === 'cura') {
          if (e.jogador.vida >= cfg.vidaJogador) return true
          e.jogador.vida = Math.min(cfg.vidaJogador, e.jogador.vida + CURA_COXINHA)
        } else {
          if (cheia(e.arsenal, it.tipo)) return true
          e.arsenal = coletar(e.arsenal, it.tipo)
        }
        sfx.life()
        return false
      })

      // Drop aleatório no chão: arma ou coxinha num ponto livre, longe do jogador.
      if (devoSoltarDrop(agora, e.ultimoDropEm, e.itens.filter(it => it.chao).length, DROPS_CHAO, e.sorteioDrop)) {
        e.ultimoDropEm = agora
        e.sorteioDrop = Math.random()
        const d = sortearDropNoChao(mapa, e.jogador, e.itens, Math.random)
        if (d) {
          e.itens.push({ ...d, chao: true })
          if (e.itens.length > 20) e.itens.shift()
          e.aviso = d.tipo === 'cura' ? '🍗 COXINHA NO MAPA' : '📦 ARMA NO MAPA'
          e.avisoAte = agora + 1200
          sfx.stage()
        }
      }

      if (e.inimigos.length === 0) {
        if (e.proximaOndaEm === 0) {
          e.score += bonusOnda(e.onda, cfg)
          e.proximaOndaEm = agora + PAUSA_ENTRE_ONDAS_MS
          e.aviso = `ONDA ${e.onda} LIMPA!`
          e.avisoAte = e.proximaOndaEm
          sfx.stage()
        } else if (agora >= e.proximaOndaEm) {
          e.onda += 1
          e.proximaOndaEm = 0
          const fase = faseDaOnda(e.onda)
          // Andar novo: mapa novo, jogador volta à entrada e o chão é varrido.
          if (fase.arena !== e.arena) {
            e.arena = fase.arena
            e.jogador = { ...e.jogador, x: INICIO.x, y: INICIO.y, ang: INICIO.ang }
            e.itens = []
            e.projeteis = []
            e.escadas = []
            e.cacos = []
            e.quedas = []
            e.celulaJogador = -1
          }
          e.inimigos = montarOnda(e.onda, cfg, e.jogador, e.semente, e.arena.mapa)
          e.falados = new Set()
          e.ultimoSomVivo = new Map()
          e.aviso = fase.ondaNoAndar === 1 ? `ANDAR ${fase.andarGlobal + 1} · ${fase.arena.nome.toUpperCase()}`
            : fase.temChefe ? `ONDA ${fase.ondaNoAndar} · CHEFE!` : `ONDA ${fase.ondaNoAndar}/${fase.ondasNoAndar}`
          e.avisoAte = agora + 1800
        }
      }

      // Contexto lido a cada quadro: girar o celular troca a largura do canvas.
      const ctx = canvasRef.current?.getContext('2d')
      if (ctx) desenhar(ctx, e, agora, deslocamento > 0, telaRef.current, fotosRef.current)

      publicarHud(e, agora, cfg)

      if (e.jogador.vida <= 0) {
        const r = aoMorrer(e.vidas, agora)
        e.vidas = r.vidasRestantes
        if (r.fimDeJogo) {
          publicarHud(e, agora, cfg)
          void encerrar(e)
          return
        }
        e.voltaEm = r.voltaEm
        e.jogador = { ...e.jogador, vida: 0 }
        e.projeteis = []
        sfx.over()
      }
      raf = requestAnimationFrame(quadro)
    }
    raf = requestAnimationFrame(quadro)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- o loop só reinicia ao entrar/sair do jogo
  }, [etapa])

  useEffect(() => {
    const baixo = (ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase()
      if (k === 'escape' || k === 'p') {
        if (ev.repeat) return
        if (etapaRef.current === 'jogando') mudarEtapa('pausado')
        else if (etapaRef.current === 'pausado') mudarEtapa('jogando')
        return
      }
      if (etapaRef.current !== 'jogando') return
      const e = estadoRef.current
      // Só no ?demo=1 (dev): K encerra a partida com pontos, para testar o fim de jogo.
      if (modoDemo && k === 'k' && e) { e.score = Math.max(e.score, 1234); e.jogador = { ...e.jogador, vida: 0 }; return }
      // Só no demo: B põe um chefe, V a velhinha e N uma galinha na frente, para testar barra, sangue e headshot.
      if (modoDemo && (k === 'b' || k === 'n' || k === 'v') && e) {
        botarNaFrente(e, k === 'b' ? 'peruBlindado' : k === 'v' ? 'velhinha' : 'galinha')
        e.arsenal = coletar(coletar(e.arsenal, 'pulso'), 'escada')
        return
      }
      if (k === 'g') { if (!ev.repeat) entradaRef.current.poder = true; return }
      const indice = Number(k) - 1
      if (e && ORDEM_ARMAS[indice]) { e.arsenal = trocar(e.arsenal, ORDEM_ARMAS[indice]); return }
      if (e && (k === 'q' || k === 'e')) { e.arsenal = proximaArma(e.arsenal, k === 'e' ? 1 : -1); return }
      entradaRef.current.teclas.add(k)
      if (k === ' ' || k.startsWith('arrow')) ev.preventDefault()
    }
    const cima = (ev: KeyboardEvent) => { entradaRef.current.teclas.delete(ev.key.toLowerCase()) }
    const oculto = () => { if (document.hidden && etapaRef.current === 'jogando') mudarEtapa('pausado') }
    const perderFoco = () => { if (etapaRef.current === 'jogando') mudarEtapa('pausado') }
    window.addEventListener('blur', perderFoco)
    window.addEventListener('keydown', baixo)
    window.addEventListener('keyup', cima)
    document.addEventListener('visibilitychange', oculto)
    return () => {
      window.removeEventListener('blur', perderFoco)
      window.removeEventListener('keydown', baixo)
      window.removeEventListener('keyup', cima)
      document.removeEventListener('visibilitychange', oculto)
    }
  }, [])

  // PC: o clique trava o ponteiro no canvas. Mouse mira, botão esquerdo atira, rodinha troca a arma.
  // Esc solta o ponteiro e pausa, como nos jogos de tiro.
  const [travado, setTravado] = useState(false)

  // PC: a primeira vez que o arranca-olho fica pronto na partida, mostra como usar.
  const dicaOlhoRef = useRef(false)
  const [dicaOlho, setDicaOlho] = useState(false)
  const olhoPronto = hud.cargaPoder >= 1
  useEffect(() => {
    if (toque || etapa !== 'jogando' || !olhoPronto || dicaOlhoRef.current) return
    dicaOlhoRef.current = true
    setDicaOlho(true)
  }, [toque, etapa, olhoPronto])
  useEffect(() => {
    if (!dicaOlho) return
    const id = window.setTimeout(() => setDicaOlho(false), 3000)
    return () => window.clearTimeout(id)
  }, [dicaOlho])
  const travarMouse = () => {
    const c = canvasRef.current
    if (!c || document.pointerLockElement === c || typeof c.requestPointerLock !== 'function') return
    const r = c.requestPointerLock() as unknown as Promise<void> | undefined
    r?.catch?.(() => undefined)
  }
  useEffect(() => {
    if (etapa !== 'jogando') {
      if (document.pointerLockElement) document.exitPointerLock()
      return
    }
    const preso = () => document.pointerLockElement !== null && document.pointerLockElement === canvasRef.current
    const mudou = () => {
      setTravado(preso())
      if (!preso() && etapaRef.current === 'jogando') mudarEtapa('pausado')
    }
    const mover = (ev: MouseEvent) => {
      if (!preso()) return
      const { giro, incl } = olharComMouse(ev.movementX, ev.movementY)
      entradaRef.current.giro += giro
      entradaRef.current.incl += incl
    }
    const apertar = (ev: MouseEvent) => {
      if (!preso()) return
      if (ev.button === 0) entradaRef.current.tiro = true
      else if (ev.button === 2) entradaRef.current.poder = true
    }
    const semMenu = (ev: MouseEvent) => { if (preso() || ev.target === canvasRef.current) ev.preventDefault() }
    const soltarBotao = (ev: MouseEvent) => { if (ev.button === 0) entradaRef.current.tiro = false }
    const rodinha = (ev: WheelEvent) => {
      const e = estadoRef.current
      if (!preso() || !e || ev.deltaY === 0) return
      ev.preventDefault()
      e.arsenal = proximaArma(e.arsenal, ev.deltaY > 0 ? 1 : -1)
    }
    document.addEventListener('pointerlockchange', mudou)
    document.addEventListener('mousemove', mover)
    document.addEventListener('mousedown', apertar)
    document.addEventListener('contextmenu', semMenu)
    document.addEventListener('mouseup', soltarBotao)
    document.addEventListener('wheel', rodinha, { passive: false })
    return () => {
      document.removeEventListener('pointerlockchange', mudou)
      document.removeEventListener('mousemove', mover)
      document.removeEventListener('mousedown', apertar)
      document.removeEventListener('contextmenu', semMenu)
      document.removeEventListener('mouseup', soltarBotao)
      document.removeEventListener('wheel', rodinha)
    }
  }, [etapa])

  // Cada controle mantém a posse do próprio ponteiro.
  const RAIO_MANCHE = 48
  const centroManche = useRef({ x: 0, y: 0 })
  const moverManche = (ev: ReactPointerEvent) => {
    const dx = ev.clientX - centroManche.current.x
    const dy = ev.clientY - centroManche.current.y
    const d = Math.hypot(dx, dy)
    const k = d > RAIO_MANCHE ? RAIO_MANCHE / d : 1
    const x = (dx * k) / RAIO_MANCHE
    const y = (dy * k) / RAIO_MANCHE
    // Zona morta radial: diagonal não trava num eixo só.
    const ativo = Math.hypot(x, y) >= 0.15
    entradaRef.current.jx = ativo ? x : 0
    entradaRef.current.jy = ativo ? y : 0
    posicionarKnob(x * RAIO_MANCHE, y * RAIO_MANCHE)
  }
  const posicionarKnob = (x: number, y: number) => {
    const k = deitado ? 1 : 0.63
    if (knobRef.current) knobRef.current.style.transform = `translate(calc(-50% + ${x * k}px), calc(-50% + ${y * k}px))`
  }
  const soltarManche = () => {
    entradaRef.current.jx = 0
    entradaRef.current.jy = 0
    posicionarKnob(0, 0)
    setOrigemManche(null)
  }
  const soltar = (ev: ReactPointerEvent, controle: 'mover' | 'mirar') => {
    if (ponteiros.current[controle] !== ev.pointerId) return
    ponteiros.current[controle] = null
    if (controle === 'mover') soltarManche()
  }

  const eventosMover = {
    onPointerDown: (ev: ReactPointerEvent) => {
      if (ev.pointerType === 'mouse') { travarMouse(); return }
      if (ponteiros.current.mover !== null) return
      ponteiros.current.mover = ev.pointerId
      centroManche.current = { x: ev.clientX, y: ev.clientY }
      const r = ev.currentTarget.getBoundingClientRect()
      setOrigemManche({ x: ev.clientX - r.left, y: ev.clientY - r.top })
      ev.currentTarget.setPointerCapture(ev.pointerId)
    },
    onPointerMove: (ev: ReactPointerEvent) => { if (ponteiros.current.mover === ev.pointerId) moverManche(ev) },
    onPointerUp: (ev: ReactPointerEvent) => soltar(ev, 'mover'),
    onPointerCancel: (ev: ReactPointerEvent) => soltar(ev, 'mover'),
    onLostPointerCapture: (ev: ReactPointerEvent) => soltar(ev, 'mover'),
  }
  const eventosMirar = {
    onPointerDown: (ev: ReactPointerEvent) => {
      if (ev.pointerType === 'mouse') { travarMouse(); return }
      if (ponteiros.current.mirar !== null) return
      Object.assign(ponteiros.current, { mirar: ev.pointerId, x: ev.clientX, y: ev.clientY, inicioEm: ev.timeStamp, arrasto: 0 })
      ev.currentTarget.setPointerCapture(ev.pointerId)
    },
    onPointerMove: (ev: ReactPointerEvent) => {
      const p = ponteiros.current
      if (p.mirar !== ev.pointerId) return
      const dx = ev.clientX - p.x
      const dy = ev.clientY - p.y
      entradaRef.current.giro += dx * 0.012
      entradaRef.current.incl -= dy * 0.005
      p.arrasto += Math.hypot(dx, dy)
      p.x = ev.clientX
      p.y = ev.clientY
    },
    onPointerUp: (ev: ReactPointerEvent) => {
      const p = ponteiros.current
      if (p.mirar === ev.pointerId && p.arrasto < TAP_PX && ev.timeStamp - p.inicioEm < TAP_MS) atirarComTap()
      soltar(ev, 'mirar')
    },
    onPointerCancel: (ev: ReactPointerEvent) => soltar(ev, 'mirar'),
    onLostPointerCapture: (ev: ReactPointerEvent) => soltar(ev, 'mirar'),
  }
  // Metralhadora: um tap solta uma rajada curta; as outras dão um disparo.
  const atirarComTap = () => {
    const ent = entradaRef.current
    ent.pulso = true
    if (estadoRef.current?.arsenal.atual !== 'metralhadora') return
    ent.tiro = true
    window.setTimeout(() => { ent.tiro = false }, RAJADA_TAP_MS)
  }
  const escolherArma = (arma: Arma) => {
    const e = estadoRef.current
    if (e) e.arsenal = trocar(e.arsenal, arma)
  }
  const iconeSobreposto: CSSProperties = {
    width: 40, height: 40, borderRadius: 10, display: 'grid', placeItems: 'center', cursor: 'pointer',
    background: '#0008', border: '1px solid #ffffff33', color: '#fff',
  }

  const botao = (cor: string): CSSProperties => ({
    border: `1px solid ${cor}80`, background: `${cor}26`, color: cor,
    borderRadius: 10, padding: '12px 16px', fontSize: 15, fontWeight: 800,
    cursor: 'pointer', fontFamily: 'inherit',
  })

  // Deitado: coluna no canto de baixo à direita. Em pé: faixa entre a cena e os
  // controles. Nunca por cima das mãos.
  const barraArmas = (
    <div style={deitado
      ? { position: 'absolute', right: 'calc(env(safe-area-inset-right) + 44px)', bottom: 'calc(env(safe-area-inset-bottom) + 16px)', display: 'flex', flexDirection: 'column', gap: 4, zIndex: 2 }
      : { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4, padding: '6px 12px 0', flexShrink: 0 }}>
      <BotaoOlho carga={hud.cargaPoder} grande={deitado || !toque} tecla={!toque} onUsar={() => { entradaRef.current.poder = true }} />
      {ORDEM_ARMAS.map((arma, i) => {
                  const ativa = hud.arsenal.atual === arma
                  const usavel = podeUsar(hud.arsenal, arma)
                  return (
                    <button
                      key={arma}
                      type="button"
                      aria-label={`${ARMAS[arma].nome}${arma === 'soco' ? '' : `, ${hud.arsenal.municao[arma]} de munição`}`}
                      aria-pressed={ativa}
                      disabled={!usavel}
                      onPointerDown={ev => { ev.stopPropagation(); escolherArma(arma) }}
                      style={{
                        ...HUD_TEXTO, minWidth: 46, padding: '4px 6px', borderRadius: 6, cursor: usavel ? 'pointer' : 'default',
                        fontSize: 10, lineHeight: 1.15, touchAction: 'none',
                        background: ativa ? '#e8c27a33' : '#0007',
                        border: `1px solid ${ativa ? '#e8c27a' : '#ffffff22'}`,
                        color: usavel ? (ativa ? '#ffd88a' : '#ddd') : '#ffffff40',
                      }}
                    >
                      <div>{i + 1} {ARMAS[arma].sigla}</div>
                      <div style={{ fontSize: 12 }}>{arma === 'soco' ? '∞' : hud.arsenal.municao[arma]}</div>
                    </button>
                  )
                })}
    </div>
  )

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 120, background: MG.page, color: MG.ink,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
      userSelect: 'none', WebkitUserSelect: 'none', overflowY: 'auto',
    }}>
      {!(deitado && etapa !== 'menu') && <header style={{
        width: '100%', maxWidth: 600, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
        padding: '10px 16px', borderBottom: `1px solid ${MG.line}`,
      }}>
        <span style={{ fontWeight: 800, fontSize: 15 }}>🎯 VANIFPS</span>
        {etapa !== 'menu' && (
          <span style={{ fontSize: 12, color: MG.muted }}>
            Andar {hud.andar} · Onda {hud.onda} · {hud.score.toLocaleString('pt-BR')} pts
          </span>
        )}
        <span style={{ flex: 1 }} />
        {podeTelaCheia && etapa !== 'menu' && (
          <button
            aria-label={toque ? 'Jogar deitado' : 'Tela cheia'}
            onClick={telaCheia}
            style={{ background: 'none', border: 'none', color: MG.ink, cursor: 'pointer', display: 'flex' }}
          >
            {toque ? <RotateCw size={20} /> : <Maximize size={20} />}
          </button>
        )}
        {(etapa === 'jogando' || etapa === 'pausado') && (
          <button
            aria-label={etapa === 'jogando' ? 'Pausar' : 'Continuar'}
            onClick={() => mudarEtapa(etapa === 'jogando' ? 'pausado' : 'jogando')}
            style={{ background: 'none', border: 'none', color: MG.ink, cursor: 'pointer', display: 'flex' }}
          >
            {etapa === 'jogando' ? <Pause size={20} /> : <Play size={20} />}
          </button>
        )}
        <button aria-label="Configurar" onClick={abrirConfig} style={{ background: 'none', border: 'none', color: MG.muted, cursor: 'pointer', display: 'flex', opacity: 0.6 }}>
          <Settings size={18} />
        </button>
      </header>}

      {etapa === 'menu' ? (
        <main style={{ width: '100%', maxWidth: 480, padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 13, color: MG.muted, lineHeight: 1.5 }}>
            Eles tomaram a granja. Cada andar tem 4 ondas, e a última traz um chefe. Pasto e Silos são a céu aberto. Depois do último andar, tudo recomeça mais difícil.
            Passe sobre as caixas para pegar armas e munição. Cada arma tem a sua munição. Troque de arma quando quiser, e use o soco-inglês para poupar bala. Coxinhas recuperam vida. Armas e coxinhas também aparecem pelo chão, de tempos em tempos.
          </p>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: MG.muted, marginBottom: 8 }}>Dificuldade:{toque ? ` (no celular, os pontos valem ×${BONUS_CELULAR.toLocaleString('pt-BR')})` : ''}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(Object.keys(DIFICULDADES) as NivelDificuldade[]).map(n => {
                const cfg = DIFICULDADES[n]
                const ativo = n === nivel
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => setNivel(n)}
                    style={{
                      padding: '12px 8px', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                      color: MG.ink, background: ativo ? '#ef444426' : MG.surface,
                      border: `1px solid ${ativo ? '#ef444480' : MG.line}`,
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{cfg.rotulo}</div>
                    <div style={{ fontSize: 11, color: MG.muted, marginTop: 2 }}>pontos ×{(toque ? cfg.multPontos * BONUS_CELULAR : cfg.multPontos).toLocaleString('pt-BR')}</div>
                  </button>
                )
              })}
            </div>
          </div>
          <VolumeMusica valor={volume} onChange={mudarVolume} />
          {midia.audios.length > 0 && <FalasMonstros ligadas={falas} onChange={mudarFalas} />}
          {midia.audios.length > 0 && falas && <VolumeVozes valor={volumeVozes} onChange={mudarVolumeVozes} />}
          {nomeJogador && (
            <div style={{ fontSize: 13, color: MG.muted, textAlign: 'center' }}>
              Jogando como <b style={{ color: MG.ink }}>{nomeJogador}</b> ·{' '}
              <button type="button" onClick={() => setPedindoNome('trocar')} style={{ background: 'none', border: 'none', padding: 0, color: MG.accent, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>trocar</button>
            </div>
          )}
          {podeTelaCheia && (
            <button type="button" onClick={() => jogar(true)} style={{ ...botao('#ef4444'), width: '100%' }}>
              {toque ? 'Jogar deitado (tela cheia)' : 'Jogar em tela cheia'}
            </button>
          )}
          <button type="button" onClick={() => jogar(false)} style={{ ...botao(podeTelaCheia ? MG.accent : '#ef4444'), width: '100%' }}>
            {!podeTelaCheia ? 'Começar' : toque ? 'Jogar em pé' : 'Jogar na janela'}
          </button>
          <button type="button" onClick={onInicio} style={{ ...botao(MG.muted), width: '100%' }}>
            Início
          </button>
          <p style={{ margin: 0, fontSize: 12, color: MG.muted, lineHeight: 1.5 }}>
            {toque && !podeTelaCheia ? 'No iPhone, desligue o bloqueio de rotação e deite o celular. ' : ''}Polegar esquerdo: mova-se para qualquer lado. Polegar direito: arraste para mirar para os lados, para cima e para baixo, e toque para atirar. Os voadores ficam no alto e os pequenos correm rente ao chão. No PC, clique na tela para mirar com o mouse: WASD anda, o botão esquerdo atira, a rodinha troca a arma e Esc pausa. Sem mouse, use as setas ← →, R/F para olhar para cima e para baixo, e Espaço para atirar. Teclas 1 a 5 ou Q/E trocam a arma. Arranca-olho: G ou botão direito no PC; botão do olho no celular. Recarrega a cada 25 s. Você tem 3 vidas.
          </p>
          <RecordeLocal recorde={recorde} />
          {pedindoNome && (
            <PedirNome
              rotulo={pedindoNome === 'trocar' ? 'Salvar' : 'Jogar'}
              onFechar={() => setPedindoNome(null)}
              onConfirmar={nome => {
                setNomeJogador(nome)
                const modo = pedindoNome
                setPedindoNome(null)
                if (modo !== 'trocar') comecar(modo === 'cheia')
              }}
              onSemNome={pedindoNome === 'trocar' ? undefined : () => {
                semNomeRef.current = true
                const modo = pedindoNome
                setPedindoNome(null)
                comecar(modo === 'cheia')
              }}
            />
          )}
        </main>
      ) : (
        <>
          {/* O mesmo div e o mesmo canvas nos dois layouts: girar o celular não remonta o jogo. */}
          <div style={deitado
            ? { position: 'fixed', inset: 0, zIndex: 1, background: '#000', touchAction: 'none' }
            : { position: 'relative', width: '100%', maxWidth: 'min(600px, calc((100dvh - 200px) * 4 / 3))', marginTop: 'auto', marginBottom: etapa === 'jogando' ? 0 : 'auto', flexShrink: 0 }}>
            <canvas
              ref={canvasRef}
              onPointerDown={(ev) => { if (ev.pointerType === 'mouse' && etapa === 'jogando') travarMouse() }}
              width={tela.rw}
              height={tela.rh}
              style={deitado
                ? { width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated', background: '#000' }
                : { width: '100%', aspectRatio: `${RW} / ${RH}`, display: 'block', imageRendering: 'pixelated', background: '#000' }}
            />

            {deitado && etapa === 'jogando' && (
              <>
                {/* Metade esquerda: o manche nasce onde o polegar encosta. */}
                <div {...eventosMover} aria-label="Movimento" style={{ position: 'absolute', left: 0, top: 56, bottom: 0, width: '45%', touchAction: 'none' }}>
                  {origemManche ? (
                    <div style={{
                      position: 'absolute', left: origemManche.x, top: origemManche.y, width: 112, height: 112,
                      transform: 'translate(-50%, -50%)', borderRadius: '50%', pointerEvents: 'none',
                      background: '#ffffff14', border: '1px solid #ffffff40',
                    }}>
                      <div ref={knobRef} style={{
                        position: 'absolute', left: '50%', top: '50%', width: 48, height: 48, borderRadius: '50%',
                        transform: 'translate(-50%, -50%)',
                        background: '#ffffff40', border: '1px solid #ffffff80',
                      }} />
                    </div>
                  ) : toque && (
                    <div style={{
                      position: 'absolute', left: 'calc(env(safe-area-inset-left) + 40px)', bottom: 28, width: 96, height: 96,
                      borderRadius: '50%', border: '1px dashed #ffffff33', pointerEvents: 'none',
                      display: 'grid', placeItems: 'center', color: '#ffffff66', fontSize: 11, fontWeight: 700,
                    }}>MOVER</div>
                  )}
                </div>
                {/* Resto da tela: arrastar mira, tap atira. */}
                <div {...eventosMirar} aria-label="Mirar e atirar" style={{ position: 'absolute', left: '45%', right: 0, top: 56, bottom: 0, touchAction: 'none' }} />
              </>
            )}

            {!toque && etapa === 'jogando' && !travado && (
              <div style={{
                position: 'absolute', left: '50%', top: '30%', transform: 'translateX(-50%)', pointerEvents: 'none',
                background: '#000a', color: '#fff', fontSize: 13, fontWeight: 700, padding: '6px 12px', borderRadius: 8,
              }}>Clique na tela para mirar com o mouse</div>
            )}

            {!toque && etapa === 'jogando' && dicaOlho && (
              <div role="status" style={{
                position: 'absolute', left: '50%', bottom: deitado ? 96 : 56, transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 3,
                ...HUD_TEXTO, background: '#000c', color: '#fff', fontSize: 14, padding: '6px 12px', borderRadius: 8,
                border: '1px solid #ff3b3080', whiteSpace: 'nowrap', animation: 'cacada-dica 3s ease-in forwards',
              }}>👁 Arranca-olho pronto: G ou botão direito</div>
            )}

            {/* HUD mínimo: vida e onda num canto, armas embaixo. Nada que tape a mira. */}
            <div style={{
              position: 'absolute', pointerEvents: 'none', ...HUD_TEXTO,
              ...(deitado ? { left: 'calc(env(safe-area-inset-left) + 12px)', top: 10 } : { left: 8, top: 6 }),
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, animation: hud.protegido ? 'cacada-protegido 0.24s steps(2) infinite' : undefined }}>
                <BarraVida vida={hud.vida} max={hud.vidaMax} largura={deitado ? 170 : 120} />
                <Coracoes vidas={hud.vidas} />
              </div>
              <div style={{ fontSize: 10, color: '#e8c27a', marginTop: 2 }}>
                ANDAR {hud.andar} · ONDA {hud.onda} · 🎯 {hud.restam} · {hud.score.toLocaleString('pt-BR')}
              </div>
            </div>
            {deitado && etapa === 'jogando' && barraArmas}

            {etapa === 'jogando' && hud.chefes.length > 0 && (
              <div style={{
                position: 'absolute', left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none',
                top: deitado ? 56 : 30, width: deitado ? 'min(420px, 46%)' : '46%', display: 'grid', gap: 4,
              }}>
                {hud.chefes.map(c => <BarraChefe key={c.id} chefe={c} compacta={!deitado} />)}
              </div>
            )}

            {etapa === 'jogando' && hud.respawn > 0 && (
              <div role="status" style={{
                position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none',
                background: 'radial-gradient(circle, #50000088, #000000cc)', ...HUD_TEXTO,
              }}>
                <div style={{ textAlign: 'center', display: 'grid', gap: 6, justifyItems: 'center' }}>
                  <div style={{ fontSize: deitado ? 22 : 16, color: '#fff' }}>Você caiu! Volta em…</div>
                  <div key={hud.respawn} style={{ fontSize: deitado ? 120 : 72, lineHeight: 1, color: '#ff3b30', animation: 'cacada-conta 1s ease-out' }}>{hud.respawn}</div>
                  <Coracoes vidas={hud.vidas} grande />
                  <div style={{ fontSize: 13, color: '#e8c27a' }}>{hud.vidas === 1 ? 'Última vida' : `${hud.vidas} vidas`}</div>
                </div>
              </div>
            )}
            <style>{'@keyframes cacada-conta { from { transform: scale(1.6); opacity: 0.3 } to { transform: scale(1); opacity: 1 } } @keyframes cacada-protegido { 50% { opacity: 0.35 } } @keyframes cacada-chefe-flash { from { filter: brightness(2.2) } to { filter: none } } @keyframes cacada-dica { 0%, 70% { opacity: 1 } 100% { opacity: 0 } } @keyframes cacada-olho-pronto { 0%, 100% { box-shadow: 0 0 6px 1px #ff3b30aa } 50% { box-shadow: 0 0 16px 4px #ff3b30 } }'}</style>

            {deitado && (
              <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8 }}>
                {(etapa === 'jogando' || etapa === 'pausado') && (
                  <button type="button" aria-label={etapa === 'jogando' ? 'Pausar' : 'Continuar'} style={iconeSobreposto}
                    onClick={() => mudarEtapa(etapa === 'jogando' ? 'pausado' : 'jogando')}>
                    {etapa === 'jogando' ? <Pause size={18} /> : <Play size={18} />}
                  </button>
                )}
                {podeTelaCheia && !emTelaCheia && (
                  <button type="button" aria-label="Tela cheia" style={iconeSobreposto} onClick={telaCheia}>
                    <Maximize size={18} />
                  </button>
                )}
                <button type="button" aria-label="Configurar" style={{ ...iconeSobreposto, opacity: 0.5 }} onClick={abrirConfig}>
                  <Settings size={16} />
                </button>
              </div>
            )}

            {etapa !== 'jogando' && (
              <div style={{
                position: 'absolute', inset: 0, background: '#000b',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16,
              }}>
                {etapa === 'pausado' ? (
                  <>
                    <button type="button" onClick={() => mudarEtapa('jogando')} style={botao(MG.accent)}>Continuar</button>
                    <div style={{ width: 'min(260px, 80%)', display: 'grid', gap: 10 }}>
                      <VolumeMusica valor={volume} onChange={mudarVolume} />
                      {midia.audios.length > 0 && <FalasMonstros ligadas={falas} onChange={mudarFalas} />}
                      {midia.audios.length > 0 && falas && <VolumeVozes valor={volumeVozes} onChange={mudarVolumeVozes} />}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>FIM DE JOGO</div>
                    <div style={{ fontSize: 14, color: MG.muted }}>
                      Onda {hud.onda} · {hud.score.toLocaleString('pt-BR')} pts · {DIFICULDADES[nivel].rotulo}
                    </div>
                    {novoRecorde && <div style={{ fontSize: 13, fontWeight: 800, color: '#ffd88a' }}>🏆 Novo recorde!</div>}
                    <FimDeJogoRanking key={partida.id} pontos={partida.pontos} andar={partida.andar} onda={partida.onda} dificuldade={nivel} corBotao={MG.accent} />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={iniciar} style={botao('#ef4444')}>Jogar de novo</button>
                      <button type="button" onClick={() => mudarEtapa('menu')} style={botao(MG.accent)}>Menu</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {!deitado && etapa === 'jogando' && barraArmas}
          {!deitado && etapa === 'jogando' && (
            <div style={{
              width: '100%', maxWidth: 600, flexShrink: 0, minHeight: 'clamp(80px, 15dvh, 112px)', marginBottom: 'auto',
              display: 'flex', alignItems: 'stretch', padding: '8px 12px',
              gap: 8, touchAction: 'none',
            }}>
              <div
                {...eventosMover}
                aria-label="Movimento"
                style={{
                  flex: 1, position: 'relative', touchAction: 'none', borderRadius: 16,
                  background: MG.surface, border: `1px solid ${MG.lineStrong}`,
                }}
              >
                <div ref={knobRef} style={{
                  position: 'absolute', left: '50%', top: '50%', width: 34, height: 34, borderRadius: '50%',
                  transform: 'translate(-50%, -50%)',
                  background: MG.card, border: `1px solid ${MG.muted}`, pointerEvents: 'none',
                }} />
              </div>
              <div
                {...eventosMirar}
                aria-label="Mirar e atirar"
                style={{
                  flex: 1.4, display: 'grid', placeItems: 'center', touchAction: 'none', borderRadius: 16, textAlign: 'center',
                  border: `1px solid ${MG.lineStrong}`, color: MG.muted, fontSize: 12, fontWeight: 700, lineHeight: 1.4,
                }}
              >ARRASTE: MIRA ↔ ↕<br />TOQUE: ATIRA</div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function VolumeMusica({ valor, onChange }: { valor: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 700, color: MG.ink }}>
      <span>🎵 Música: {valor === 0 ? 'desligada' : `${Math.round(valor * 100)}%`}</span>
      <input
        type="range" min={0} max={1} step={0.05} value={valor}
        onChange={ev => onChange(Number(ev.target.value))}
        aria-label="Volume da música"
        style={{ width: '100%', accentColor: '#ef4444' }}
      />
    </label>
  )
}

function VolumeVozes({ valor, onChange }: { valor: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 700, color: MG.ink }}>
      <span>🗣️ Vozes: {valor === 0 ? 'desligadas' : `${Math.round(valor * 100)}%`}</span>
      <input
        type="range" min={0} max={1} step={0.05} value={valor}
        onChange={ev => onChange(Number(ev.target.value))}
        aria-label="Volume das vozes"
        style={{ width: '100%', accentColor: '#ef4444' }}
      />
    </label>
  )
}

function FalasMonstros({ ligadas, onChange }: { ligadas: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13, fontWeight: 700, color: MG.ink, cursor: 'pointer' }}>
      <span>👹 Falas dos monstros: {ligadas ? 'ligadas' : 'desligadas'}</span>
      <input
        type="checkbox" role="switch" checked={ligadas}
        onChange={ev => onChange(ev.target.checked)}
        aria-label="Falas dos monstros"
        style={{ width: 20, height: 20, accentColor: '#ef4444', cursor: 'pointer', flexShrink: 0 }}
      />
    </label>
  )
}

function RecordeLocal({ recorde }: { recorde: Recorde | null }) {
  return (
    <div style={{ background: MG.surface, border: `1px solid ${MG.line}`, borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>🏆 SEU RECORDE</div>
      {recorde ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span>Andar {recorde.andar} · Onda {recorde.onda} · {DIFICULDADES[recorde.nivel]?.rotulo ?? ''}</span>
          <span style={{ fontWeight: 700 }}>{recorde.score.toLocaleString('pt-BR')}</span>
        </div>
      ) : (
        <div style={{ fontSize: 12, color: MG.muted }}>Nenhuma partida ainda. Comece agora!</div>
      )}
    </div>
  )
}

function Coracoes({ vidas, grande = false }: { vidas: number; grande?: boolean }) {
  const tam = grande ? 22 : 13
  return (
    <span aria-label={`${vidas} de ${VIDAS_JOGADOR} vidas`} style={{ display: 'inline-flex', gap: 2 }}>
      {Array.from({ length: VIDAS_JOGADOR }, (_, k) => (
        <Heart key={k} size={tam} strokeWidth={2.5} color={k < vidas ? '#ff3b30' : '#ffffff55'} fill={k < vidas ? '#ff3b30' : 'none'} />
      ))}
    </span>
  )
}

/** Barra do chefe no alto: rastro branco atrás da vermelha, pisca no acerto. */
function BarraChefe({ chefe, compacta }: { chefe: ChefeNaBarra & { atingido: boolean }; compacta: boolean }) {
  const pct = Math.max(0, Math.min(1, chefe.vida / chefe.vidaMax))
  return (
    <div role="meter" aria-label={`Vida do chefe ${STATS_INIMIGO[chefe.tipo].nome}`} aria-valuemin={0} aria-valuemax={chefe.vidaMax} aria-valuenow={Math.ceil(chefe.vida)}
      style={{ ...HUD_TEXTO, display: 'grid', gap: 2 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: compacta ? 9 : 12, color: '#ffd88a' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>☠ {STATS_INIMIGO[chefe.tipo].nome.toUpperCase()}</span>
        <span>{Math.ceil(chefe.vida)}/{Math.ceil(chefe.vidaMax)}</span>
      </div>
      <div key={chefe.atingido ? `a${chefe.vida}` : 'n'} style={{
        position: 'relative', height: compacta ? 7 : 11, borderRadius: 4, overflow: 'hidden',
        background: 'rgba(0,0,0,0.75)', border: '2px solid rgba(0,0,0,0.9)', boxShadow: '0 0 0 1px rgba(255,216,138,0.35)',
        animation: chefe.atingido ? 'cacada-chefe-flash 0.25s ease-out' : undefined,
      }}>
        <div style={{ position: 'absolute', inset: 0, width: `${pct * 100}%`, background: '#ffffff', transition: 'width 700ms ease-out 200ms' }} />
        <div style={{ position: 'absolute', inset: 0, width: `${pct * 100}%`, background: 'linear-gradient(#ff4d3d, #b3121f)', transition: 'width 120ms linear' }} />
      </div>
    </div>
  )
}

/** Arranca-olho: preenchimento radial enquanto recarrega; pronto, brilha. */
function BotaoOlho({ carga, grande, tecla, onUsar }: { carga: number; grande: boolean; tecla: boolean; onUsar: () => void }) {
  const pronto = carga >= 1
  const tam = grande ? 52 : 40
  const segundos = Math.ceil((1 - carga) * RECARGA_PODER_MS / 1000)
  return (
    <button
      type="button"
      aria-label={pronto ? 'Arranca-olho pronto' : `Arranca-olho recarregando, ${segundos} s`}
      aria-keyshortcuts={tecla ? 'G' : undefined}
      title={tecla ? 'Arranca-olho (G ou botão direito)' : undefined}
      disabled={!pronto}
      onPointerDown={ev => { ev.stopPropagation(); if (pronto) onUsar() }}
      style={{
        width: tam, height: tam, borderRadius: '50%', padding: 0, touchAction: 'none', cursor: pronto ? 'pointer' : 'default',
        alignSelf: 'center', display: 'grid', placeItems: 'center', position: 'relative', flexShrink: 0,
        border: `2px solid ${pronto ? '#ff3b30' : '#ffffff33'}`,
        background: `conic-gradient(${pronto ? '#ff3b30aa' : '#ff3b3055'} ${carga * 360}deg, #000a 0deg)`,
        animation: pronto ? 'cacada-olho-pronto 1.2s ease-in-out infinite' : undefined,
        color: pronto ? '#fff' : '#ffffff88',
      }}
    >
      <Eye size={grande ? 24 : 18} strokeWidth={2.5} />
      {!pronto && <span style={{ ...HUD_TEXTO, position: 'absolute', bottom: -2, right: -2, fontSize: 9, color: '#ddd' }}>{segundos}</span>}
      {tecla && (
        <span aria-hidden style={{
          ...HUD_TEXTO, position: 'absolute', top: -4, left: -4, minWidth: 16, height: 16, borderRadius: 4, fontSize: 10, lineHeight: '14px',
          background: '#111', border: '1px solid #ffffff99', color: '#fff', textAlign: 'center',
        }}>G</span>
      )}
    </button>
  )
}
