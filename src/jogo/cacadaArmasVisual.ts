// Armas em primeira pessoa, desenhadas no canvas de baixa
// resolução. Volume por faces: topo claro, frente média, lateral escura.

import type { Arma } from './cacadaArsenal'

type Pt = [number, number]

function rgb(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`
}

function face(ctx: CanvasRenderingContext2D, pts: Pt[], cor: string) {
  ctx.fillStyle = cor
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.closePath()
  ctx.fill()
}

/** Caixa em perspectiva simples: frente (x,y,w,h) e profundidade (dx,dy) para cima e para o lado. */
function caixa(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dx: number, dy: number, cor: string) {
  face(ctx, [[x, y], [x + dx, y - dy], [x + w + dx, y - dy], [x + w, y]], rgb(cor, 1.25))
  if (dx > 0) face(ctx, [[x + w, y], [x + w + dx, y - dy], [x + w + dx, y + h - dy], [x + w, y + h]], rgb(cor, 0.6))
  else face(ctx, [[x, y], [x + dx, y - dy], [x + dx, y + h - dy], [x, y + h]], rgb(cor, 0.6))
  face(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], rgb(cor, 0.95))
}

function clarao(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, cor: string, agora: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.35, cor)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  const pontas = 7
  for (let i = 0; i <= pontas * 2; i++) {
    const a = (i / (pontas * 2)) * Math.PI * 2 + agora / 40
    const rr = i % 2 === 0 ? r : r * 0.45
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.fill()
}

const PELE = '#c98d62'
const JAQUETA = '#2b2622'
const LATAO = '#d9ad4f'

/** Punho fechado com soco-inglês. `s` escala (perto = maior), `espelho` = mão esquerda. */
function punho(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, espelho: boolean, rh: number) {
  const lado = espelho ? -1 : 1
  // Antebraço com manga de couro saindo da borda de baixo.
  face(ctx, [[cx - 14 * s * lado, cy + 10 * s], [cx + 16 * s * lado, cy + 8 * s], [cx + 30 * s * lado, rh], [cx - 24 * s * lado, rh]], rgb(JAQUETA, 0.9))
  face(ctx, [[cx + 16 * s * lado, cy + 8 * s], [cx + 22 * s * lado, cy + 12 * s], [cx + 38 * s * lado, rh], [cx + 30 * s * lado, rh]], rgb(JAQUETA, 0.55))
  face(ctx, [[cx - 15 * s * lado, cy + 8 * s], [cx + 17 * s * lado, cy + 6 * s], [cx + 18 * s * lado, cy + 14 * s], [cx - 16 * s * lado, cy + 16 * s]], rgb(JAQUETA, 1.35))
  // Mão: dorso, lateral e dedos dobrados.
  const x0 = cx - 15 * s
  caixa(ctx, x0, cy - 14 * s, 30 * s, 22 * s, 6 * s * lado, 6 * s, PELE)
  for (let d = 0; d < 4; d++) {
    const fx = x0 + d * 7.5 * s
    face(ctx, [[fx + 0.6 * s, cy - 14 * s], [fx + 7 * s, cy - 14 * s], [fx + 7 * s, cy - 4 * s], [fx + 0.6 * s, cy - 4 * s]], rgb(PELE, d % 2 ? 0.88 : 1.02))
    face(ctx, [[fx + 0.6 * s, cy - 4 * s], [fx + 7 * s, cy - 4 * s], [fx + 6 * s, cy - 2.6 * s], [fx + 1.6 * s, cy - 2.6 * s]], rgb(PELE, 0.62))
  }
  // Polegar por cima dos dedos.
  face(ctx, [[cx - 12 * s * lado, cy + 1 * s], [cx + 6 * s * lado, cy - 1 * s], [cx + 8 * s * lado, cy + 4 * s], [cx - 12 * s * lado, cy + 6 * s]], rgb(PELE, 0.8))
  // Soco-inglês: barra e quatro anéis com brilho.
  caixa(ctx, x0 - 1 * s, cy - 17 * s, 32 * s, 5 * s, 4 * s * lado, 3 * s, LATAO)
  for (let d = 0; d < 4; d++) {
    const rx = x0 + 3.75 * s + d * 7.5 * s
    ctx.fillStyle = rgb(LATAO, 0.7)
    ctx.beginPath(); ctx.ellipse(rx, cy - 15 * s, 3.6 * s, 2.6 * s, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = rgb(LATAO, 1.3)
    ctx.beginPath(); ctx.ellipse(rx - 0.8 * s, cy - 16 * s, 1.5 * s, 0.9 * s, 0, 0, Math.PI * 2); ctx.fill()
  }
}

export interface PoseArma {
  /** 0..1 desde o início do golpe/disparo; 1 = parado. */
  golpe: number
  /** Qual mão dá o soco: alterna a cada golpe. */
  maoDireita: boolean
  balanco: number
  agora: number
}

// Escala da arma na tela, ancorada no meio da borda de baixo. Em 1 o punho
// tinha 30 px e sumia atrás do HUD; estilo Doom, a arma ocupa o terço de baixo.
// Menor e mais baixa: com o campo de visão aberto, a mão tapa menos a cena.
const ESCALA_ARMA = 1.36
const DESCIDA_ARMA = 6

export function desenharArmaNaMao(ctx: CanvasRenderingContext2D, arma: Arma, rw: number, rh: number, p: PoseArma) {
  ctx.save()
  ctx.translate(rw / 2, rh + DESCIDA_ARMA)
  ctx.scale(ESCALA_ARMA, ESCALA_ARMA)
  ctx.translate(-rw / 2, -rh)
  desenharSemEscala(ctx, arma, rw, rh, p)
  ctx.restore()
}

function desenharSemEscala(ctx: CanvasRenderingContext2D, arma: Arma, rw: number, rh: number, p: PoseArma) {
  const meio = rw / 2
  const bx = p.balanco
  const by = Math.abs(p.balanco) * 0.8
  // Pico no começo do golpe e volta suave.
  const impulso = p.golpe < 1 ? Math.sin(Math.min(1, p.golpe) * Math.PI) : 0

  if (arma === 'soco') {
    const socoD = p.maoDireita ? impulso : 0
    const socoE = p.maoDireita ? 0 : impulso
    punho(ctx, meio - 50 + bx + socoE * 40, rh - 40 + by - socoE * 46, 1 + socoE * 0.45, true, rh)
    punho(ctx, meio + 50 + bx - socoD * 40, rh - 40 + by - socoD * 46, 1 + socoD * 0.45, false, rh)
    return
  }

  const recuo = impulso * 7
  const x = meio + bx
  const y = rh + by + recuo
  if (arma === 'pulso') pistola(ctx, x, y, impulso, p.agora)
  else if (arma === 'dispersor') escopeta(ctx, x, y, impulso, p.agora)
  else if (arma === 'escada') lancaEscadas(ctx, x, y + impulso * 5, impulso, p.golpe)
  else metralhadora(ctx, x, y, impulso, p.agora)
}

// --- Armas de fogo: vistas de trás e de cima, cano subindo para a mira no centro. ---
// Coordenadas sem escala, ancoradas no meio da borda de baixo (x, y); a escala de
// `desenharArmaNaMao` leva a boca do cano para logo abaixo da mira.

const CONTORNO = 'rgba(8,8,10,0.85)'

/** Polígono preenchido e contornado: a peça lê separada do fundo e das outras peças. */
function peca(ctx: CanvasRenderingContext2D, pts: Pt[], cor: string, linha = 1.1) {
  face(ctx, pts, cor)
  ctx.strokeStyle = CONTORNO
  ctx.lineWidth = linha
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** Trapézio em perspectiva: base larga embaixo (perto), topo estreito em cima (longe). */
function trapezio(cx: number, yBase: number, wBase: number, yTopo: number, wTopo: number): Pt[] {
  return [[cx - wBase / 2, yBase], [cx + wBase / 2, yBase], [cx + wTopo / 2, yTopo], [cx - wTopo / 2, yTopo]]
}

/** Peça com volume: face de cima clara e um filete lateral escuro à direita. */
function prisma(ctx: CanvasRenderingContext2D, cx: number, yBase: number, wBase: number, yTopo: number, wTopo: number, cor: string, lado = 3) {
  peca(ctx, [[cx + wBase / 2, yBase], [cx + wBase / 2 + lado, yBase - 2], [cx + wTopo / 2 + lado * 0.6, yTopo - 1], [cx + wTopo / 2, yTopo]], rgb(cor, 0.55))
  peca(ctx, trapezio(cx, yBase, wBase, yTopo, wTopo), rgb(cor, 1))
  // Brilho no meio do topo.
  face(ctx, trapezio(cx - wBase * 0.12, yBase - 2, wBase * 0.18, yTopo + 2, wTopo * 0.18), rgb(cor, 1.45))
}

function boca(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, cor: string) {
  ctx.fillStyle = rgb(cor, 0.8)
  ctx.beginPath(); ctx.ellipse(cx, cy, rx + 1.4, ry + 1, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = CONTORNO; ctx.lineWidth = 1; ctx.stroke()
  ctx.fillStyle = '#050607'
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill()
}

/** Mão fechada no cabo, com a manga da jaqueta saindo da borda de baixo. */
function maoNoCabo(ctx: CanvasRenderingContext2D, cx: number, cy: number, rh: number, larg: number) {
  peca(ctx, [[cx - larg * 0.7, cy + 14], [cx + larg * 0.7, cy + 14], [cx + larg, rh + 2], [cx - larg, rh + 2]], rgb(JAQUETA, 0.95))
  peca(ctx, [[cx - larg * 0.55, cy - 2], [cx + larg * 0.55, cy - 2], [cx + larg * 0.65, cy + 16], [cx - larg * 0.65, cy + 16]], rgb(PELE, 0.95))
  // Dedos por cima do cabo.
  for (let d = 0; d < 3; d++) {
    const fy = cy + 1 + d * 4.5
    peca(ctx, [[cx - larg * 0.5, fy], [cx + larg * 0.1, fy - 1], [cx + larg * 0.12, fy + 3.5], [cx - larg * 0.5, fy + 4]], rgb(PELE, d % 2 ? 0.85 : 1.02), 0.8)
  }
  // Polegar subindo pelo lado.
  peca(ctx, [[cx + larg * 0.3, cy + 2], [cx + larg * 0.55, cy - 6], [cx + larg * 0.68, cy - 4], [cx + larg * 0.5, cy + 6]], rgb(PELE, 1.12), 0.8)
}

/** Mão de apoio por baixo do guarda-mão (esquerda). */
function maoDeApoio(ctx: CanvasRenderingContext2D, cx: number, cy: number, rh: number) {
  peca(ctx, [[cx - 12, cy + 10], [cx + 8, cy + 8], [cx - 6, rh + 2], [cx - 40, rh + 2]], rgb(JAQUETA, 0.9))
  peca(ctx, [[cx - 14, cy - 2], [cx + 12, cy - 4], [cx + 10, cy + 10], [cx - 14, cy + 12]], rgb(PELE, 0.9))
  for (let d = 0; d < 3; d++) peca(ctx, [[cx - 12 + d * 7, cy - 6], [cx - 6 + d * 7, cy - 7], [cx - 5 + d * 7, cy - 1], [cx - 11 + d * 7, cy]], rgb(PELE, 1.05), 0.8)
}

function pistola(ctx: CanvasRenderingContext2D, x: number, y: number, impulso: number, agora: number) {
  const topo = y - 66
  if (impulso > 0.2) clarao(ctx, x, topo - 4, 18, '#38e1ff', agora)
  // Cabo descendo para a mão.
  peca(ctx, trapezio(x, y - 18, 16, y - 34, 13), '#24292f')
  // Ferrolho: longo, afinando para a frente.
  prisma(ctx, x, y - 30, 24, topo, 13, '#5b6773')
  // Faixa de energia no topo.
  peca(ctx, trapezio(x, y - 34, 6, topo + 6, 3.5), '#5ff0ff', 0.8)
  // Alça de mira atrás (dois dentes) e massa de mira na frente.
  peca(ctx, [[x - 9, y - 31], [x - 4, y - 31], [x - 4, y - 37], [x - 9, y - 37]], '#1c2127', 0.8)
  peca(ctx, [[x + 4, y - 31], [x + 9, y - 31], [x + 9, y - 37], [x + 4, y - 37]], '#1c2127', 0.8)
  peca(ctx, [[x - 1.5, topo + 1], [x + 1.5, topo + 1], [x + 1.5, topo - 4], [x - 1.5, topo - 4]], '#ff8a3d', 0.7)
  boca(ctx, x, topo, 4, 2.2, '#5b6773')
  maoNoCabo(ctx, x, y - 22, y + 30, 22)
}

function escopeta(ctx: CanvasRenderingContext2D, x: number, y: number, impulso: number, agora: number) {
  const topo = y - 70
  if (impulso > 0.2) clarao(ctx, x, topo - 6, 30, '#ffb347', agora)
  // Mão de apoio por baixo da telha: a arma passa por cima e só os dedos aparecem na borda.
  maoDeApoio(ctx, x - 20, y - 40, y + 30)
  // Coronha de madeira saindo por baixo.
  peca(ctx, trapezio(x, y + 2, 34, y - 18, 26), '#7a4a26')
  // Caixa da culatra.
  prisma(ctx, x, y - 16, 34, y - 30, 30, '#40454b', 3)
  // Dois canos lado a lado, afinando para a frente, com a fita no meio.
  prisma(ctx, x - 8, y - 28, 15, topo, 9, '#4a5057', 2)
  prisma(ctx, x + 8, y - 28, 15, topo, 9, '#4a5057', 2)
  peca(ctx, trapezio(x, y - 28, 3, topo, 2), '#2a2e33', 0.7)
  // Telha de madeira no meio dos canos.
  peca(ctx, trapezio(x, y - 38, 38, y - 50, 30), '#8a5a32')
  for (let k = 0; k < 3; k++) face(ctx, trapezio(x, y - 41 - k * 3.2, 34 - k * 2.6, y - 42 - k * 3.2, 33 - k * 2.6), rgb('#8a5a32', 0.65))
  boca(ctx, x - 8, topo, 4, 2.2, '#4a5057')
  boca(ctx, x + 8, topo, 4, 2.2, '#4a5057')
  // Massa de mira (contas) entre as bocas.
  ctx.fillStyle = '#f2d36b'; ctx.beginPath(); ctx.arc(x, topo - 2, 1.5, 0, Math.PI * 2); ctx.fill()
  maoNoCabo(ctx, x + 2, y - 10, y + 30, 26)
}

function metralhadora(ctx: CanvasRenderingContext2D, x: number, y: number, impulso: number, agora: number) {
  const tremor = impulso > 0 ? Math.sin(agora / 9) * 1.5 : 0
  x += tremor
  const topo = y - 72
  if (impulso > 0.1) clarao(ctx, x, topo - 4, 22, '#fff176', agora)
  maoDeApoio(ctx, x - 16, y - 40, y + 30)
  // Carregador curvo à esquerda.
  peca(ctx, [[x - 14, y - 26], [x - 4, y - 26], [x - 10, y - 6], [x - 24, y - 8]], '#2b2e33')
  // Caixa da culatra.
  prisma(ctx, x, y - 14, 30, y - 36, 26, '#565b62', 3)
  // Alça de transporte com mira.
  peca(ctx, [[x - 6, y - 34], [x + 6, y - 34], [x + 5, y - 42], [x - 5, y - 42]], '#2f3338', 0.8)
  peca(ctx, [[x - 2, y - 42], [x + 2, y - 42], [x + 2, y - 46], [x - 2, y - 46]], '#1b1d20', 0.7)
  // Cano com refrigeração vazada.
  prisma(ctx, x, y - 36, 14, topo, 8, '#3a3d42', 2)
  for (let k = 0; k < 5; k++) {
    const fy = y - 42 - k * 5.5
    const w = 11 - k * 1.1
    face(ctx, trapezio(x, fy, w, fy - 2, w - 0.4), '#111316')
  }
  // Quebra-chama na ponta.
  peca(ctx, trapezio(x, topo + 4, 9, topo, 8), '#26282c', 0.8)
  boca(ctx, x, topo, 3.4, 1.9, '#3a3d42')
  maoNoCabo(ctx, x + 4, y - 10, y + 30, 24)
}

const MADEIRA = '#b07a3e'

/** Escadinha de perfil (triângulo retângulo em degraus) apoiada em (cx, base). */
function escadinha(ctx: CanvasRenderingContext2D, cx: number, base: number, lado: number) {
  const n = 4
  const w = lado / n
  const x0 = cx - lado / 2
  const pts: Pt[] = [[x0, base], [x0 + lado, base], [x0 + lado, base - lado]]
  for (let i = 1; i < n; i++) {
    pts.push([x0 + lado - i * w, base - lado + (i - 1) * w])
    pts.push([x0 + lado - i * w, base - lado + i * w])
  }
  pts.push([x0, base - w])
  peca(ctx, pts, MADEIRA, 1.2)
  // Filete claro no piso de cada degrau.
  for (let i = 0; i < n; i++) {
    const y = base - lado + i * w + 0.9
    face(ctx, [[x0 + lado - (i + 1) * w + 0.8, y], [x0 + lado - i * w - 0.8, y], [x0 + lado - i * w - 0.8, y + 1.2], [x0 + lado - (i + 1) * w + 0.8, y + 1.2]], rgb(MADEIRA, 1.45))
  }
}

/** Lança-escadas: caixote verde-oliva com boca larga e uma escadinha carregada em cima. */
function lancaEscadas(ctx: CanvasRenderingContext2D, x: number, y: number, impulso: number, golpe: number) {
  const topo = y - 64
  maoDeApoio(ctx, x - 24, y - 36, y + 30)
  // Corpo largo e curto, afinando para a frente.
  prisma(ctx, x, y - 6, 50, y - 40, 40, '#55623d', 4)
  // Tubo de lançamento por cima, com cintas.
  prisma(ctx, x, y - 36, 34, topo, 24, '#46512f', 3)
  for (const k of [0.25, 0.6]) {
    const fy = y - 36 + (topo - (y - 36)) * k
    const w = 34 + (24 - 34) * k
    peca(ctx, trapezio(x, fy + 1.5, w + 2, fy - 1.5, w + 1.6), '#2b311d', 0.7)
  }
  boca(ctx, x, topo, 10, 4.2, '#46512f')
  // Escada carregada: some no disparo e volta subindo do trilho.
  const recarga = golpe < 1 ? Math.max(0, (golpe - 0.45) / 0.55) : 1
  if (recarga > 0) {
    ctx.save()
    ctx.globalAlpha = Math.min(1, recarga * 1.4)
    escadinha(ctx, x - 2, y - 40 + (1 - recarga) * 10, 20)
    ctx.restore()
  }
  if (impulso > 0.3) {
    // Sopro de poeira de madeira saindo da boca.
    ctx.fillStyle = `rgba(214,190,150,${0.6 * impulso})`
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.45
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 12 * impulso, topo - 4 + Math.sin(a) * 9 * impulso, 3 + impulso * 3, 0, Math.PI * 2); ctx.fill()
    }
  }
  // Gatilho vermelho e a mão no cabo.
  peca(ctx, [[x + 6, y - 12], [x + 12, y - 12], [x + 12, y - 6], [x + 6, y - 6]], '#b3262b', 0.8)
  maoNoCabo(ctx, x + 6, y - 6, y + 30, 26)
}

