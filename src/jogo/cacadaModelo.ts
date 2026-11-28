import { STATS_INIMIGO, altitude, type Inimigo, type Jogador, type TipoInimigo } from './cacadaLogica'
import { ALTURA_DEGRAU, BORDA_PATAMAR, DEGRAUS, FUNDO_PATAMAR, PROF_DEGRAU, poseDaQueda } from './cacadaQueda'

type Ponto = [number, number, number]
const CANTOS: Ponto[] = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
]
const FACES = [
  [0, 3, 2, 1], [0, 1, 5, 4], [1, 2, 6, 5],
  [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7],
]
const LUZ = [0.5, 0.78, 0.9, 0.67, 0.82, 1]

interface Paleta {
  plumagem: string
  asa: string
  cabeca?: string
  bico: string
  crista: string
  pernas: string
  /** Leque de penas atrás (peru). */
  leque?: string
  /** Barbela pendurada no bico (peru). */
  barbela?: string
  /** Placas de metal no corpo e capacete. */
  armadura?: string
  /** Lenço na cabeça (galinhaMae). */
  lenco?: string
  /** Cauda alta e larga, de chefe. */
  caudaGrande?: boolean
  /** Sem crista (pintinho). */
  semCrista?: boolean
}

export const PALETAS: Record<Exclude<TipoInimigo, 'ovo' | 'urubu' | 'rato' | 'velhinha'>, Paleta> = {
  galinha: { plumagem: '#eee1ba', asa: '#d9ab72', bico: '#ffb841', crista: '#ec473f', pernas: '#e5a449' },
  galo: { plumagem: '#c67334', asa: '#d9ab72', bico: '#ffb841', crista: '#ec473f', pernas: '#e5a449' },
  pintinho: { plumagem: '#ffd83a', asa: '#f2c21f', bico: '#ff8a1f', crista: '#ffd83a', pernas: '#ff8a1f', semCrista: true },
  peru: { plumagem: '#5b3a26', asa: '#7a5236', cabeca: '#9fb7d6', bico: '#d8b46a', crista: '#d8343a', pernas: '#c9925a', leque: '#8a5a32', barbela: '#d8343a' },
  cuspidor: { plumagem: '#8fa257', asa: '#6f8240', bico: '#ffb841', crista: '#b93fd1', pernas: '#e5a449' },
  galoGigante: { plumagem: '#8d503a', asa: '#b56f48', bico: '#ffb841', crista: '#ff2d2d', pernas: '#e5a449', caudaGrande: true },
  chefe: { plumagem: '#8d503a', asa: '#b56f48', bico: '#ffb841', crista: '#ff2d2d', pernas: '#e5a449', caudaGrande: true },
  galinhaMae: { plumagem: '#f6f1e6', asa: '#e3d6bd', bico: '#ffb841', crista: '#ec473f', pernas: '#e5a449', lenco: '#e85d9a', caudaGrande: true },
  peruBlindado: { plumagem: '#4a2f20', asa: '#6a4a32', cabeca: '#9fb7d6', bico: '#d8b46a', crista: '#d8343a', pernas: '#c9925a', leque: '#6b4a2e', barbela: '#d8343a', armadura: '#8b9299', caudaGrande: true },
}

type Transf = (p: Ponto) => Ponto
type Face = { pontos: Ponto[]; z: number; cor: string; luz: number }
type Bloco = (x: number, y: number, z: number, lx: number, ly: number, lz: number, cor: string, tf?: Transf) => void

/** Gira no plano x-z em volta de `pivo` ([x, z]). Ângulo positivo leva o alto para a frente (+x). */
function girarY(px: number, pz: number, ang: number): Transf {
  const c = Math.cos(ang), s = Math.sin(ang)
  return ([x, y, z]) => {
    const dx = x - px, dz = z - pz
    return [px + dx * c + dz * s, y, pz - dx * s + dz * c]
  }
}

/** Monta blocos no espaço do modelo (x frente, y lado, z cima) e projeta na tela. */
function criarBloco(
  ox: number, oy: number, ang: number, escala: number, base: number, j: Jogador,
  largura: number, focal: number, focalV: number, horizonte: number, faces: Face[],
): Bloco {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const ca = Math.cos(j.ang)
  const sa = Math.sin(j.ang)
  return (x, y, z, lx, ly, lz, cor, tf) => {
    const vertices = CANTOS.map(([a, b, d]): Ponto => {
      let local: Ponto = [x + a * lx, y + b * ly, z + d * lz]
      if (tf) local = tf(local)
      const frente = local[0] * escala
      const lado = local[1] * escala
      const dx = ox - j.x + frente * c - lado * s
      const dy = oy - j.y + frente * s + lado * c
      const profundidade = dx * ca + dy * sa
      const inv = 1 / Math.max(0.1, profundidade)
      return [
        largura / 2 + (dy * ca - dx * sa) * focal * inv,
        horizonte + (0.5 - base - local[2] * escala) * focalV * inv,
        profundidade,
      ]
    })
    FACES.forEach((face, indice) => {
      const pontos = face.map(v => vertices[v])
      if (pontos.some(p => p[2] <= 0.1)) return
      const [a, b, d] = pontos
      if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) <= 0) return
      faces.push({ pontos, z: pontos.reduce((soma, p) => soma + p[2], 0) / 4, cor, luz: LUZ[indice] })
    })
  }
}

const VELHINHA = {
  pele: '#efc6a4', peleSombra: '#d9a27f', cabelo: '#dcdcdc', coque: '#f1f1f1', oculos: '#141414', lente: '#a9d8ff',
  vestido: '#c24d7f', barra: '#7c2f55', flor: '#ffe066', florBranca: '#ffffff', xale: '#6f5f86', xaleEscuro: '#54476a',
  meia: '#cdb79a', sapato: '#2b1d14', madeira: '#7a4a24', cabo: '#4f2e14',
}
/** Corcunda: tronco dobrado para a frente a partir do quadril. */
const CURVA_TRONCO = 0.78
const QUADRIL_Z = 0.33

interface MovVelhinha { passo: number; ginga: number; balanco: number; golpe: number }

function movVelhinha(i: Pick<Inimigo, 'passos' | 'ultimoAtaqueEm'>, agora: number): MovVelhinha {
  const fase = (i.passos ?? 0) * 13
  const tempoGolpe = (agora - (i.ultimoAtaqueEm ?? -Infinity)) / 380
  return {
    passo: Math.sin(fase),
    ginga: Math.sin(fase * 0.5) * 0.022,
    balanco: Math.abs(Math.sin(fase)) * 0.016,
    golpe: tempoGolpe >= 0 && tempoGolpe < 1 ? Math.sin(tempoGolpe * Math.PI) : 0,
  }
}

/** Centro da cabeça da velhinha no espaço do modelo: para a frente e baixa. */
function cabecaVelhinha(m: MovVelhinha): Ponto {
  return [0.215 + m.golpe * 0.03, m.ginga, 0.45 + m.balanco]
}

function montarVelhinha(bloco: Bloco, m: MovVelhinha, comBengala: boolean) {
  const V = VELHINHA
  const { passo, ginga, balanco, golpe } = m
  for (const lado of [-1, 1]) {
    const px = passo * lado * 0.05
    const ergue = Math.max(0, passo * lado) * 0.025
    bloco(px + 0.015, lado * 0.055, 0.02 + ergue, 0.045, 0.03, 0.02, V.sapato)
    bloco(px, lado * 0.055, 0.11 + ergue, 0.016, 0.016, 0.07, V.meia)
  }
  const z = (v: number) => v + balanco
  // Saia: barra escura embaixo, vestido florido em cima.
  bloco(0, ginga, z(0.2), 0.12, 0.11, 0.05, V.barra)
  bloco(0, ginga, z(0.29), 0.11, 0.1, 0.05, V.vestido)
  for (const [fx, fy, fz, cor] of [
    [0.112, 0.05, 0.28, V.flor], [0.112, -0.045, 0.31, V.florBranca], [0.122, 0.0, 0.215, V.florBranca],
    [0.122, -0.06, 0.19, V.flor], [0.03, 0.105, 0.27, V.flor], [-0.04, -0.105, 0.3, V.flor], [-0.05, 0.115, 0.2, V.florBranca],
  ] as const) bloco(fx, fy + ginga, z(fz), 0.014, 0.014, 0.014, cor)
  // Tronco dobrado, com a corcunda nas costas e o xale por cima.
  const tronco = girarY(0, z(QUADRIL_Z), CURVA_TRONCO + passo * 0.04 + golpe * 0.12)
  bloco(0, ginga, z(0.43), 0.09, 0.095, 0.1, V.vestido, tronco)
  bloco(0.092, ginga + 0.03, z(0.4), 0.008, 0.014, 0.014, V.flor, tronco)
  bloco(0.092, ginga - 0.04, z(0.46), 0.008, 0.014, 0.014, V.florBranca, tronco)
  bloco(-0.075, ginga, z(0.49), 0.07, 0.088, 0.08, V.xale, tronco)
  bloco(-0.01, ginga, z(0.515), 0.1, 0.115, 0.04, V.xale, tronco)
  bloco(-0.115, ginga, z(0.43), 0.02, 0.09, 0.07, V.xaleEscuro, tronco)
  for (const lado of [-1, 1]) bloco(0.075, ginga + lado * 0.07, z(0.44), 0.02, 0.025, 0.075, V.xaleEscuro, tronco)
  // Cabeça para a frente e baixa: pescoço curto, coque, óculos.
  const [hx, hy, hz] = cabecaVelhinha(m)
  bloco(hx - 0.06, hy, hz - 0.01, 0.03, 0.035, 0.03, V.peleSombra)
  bloco(hx, hy, hz, 0.065, 0.06, 0.065, V.pele)
  bloco(hx - 0.01, hy, hz + 0.06, 0.066, 0.066, 0.022, V.cabelo)
  bloco(hx - 0.055, hy, hz + 0.01, 0.022, 0.066, 0.06, V.cabelo)
  bloco(hx - 0.07, hy, hz + 0.1, 0.035, 0.035, 0.035, V.coque)
  bloco(hx + 0.07, hy, hz - 0.012, 0.012, 0.01, 0.014, V.peleSombra)
  bloco(hx + 0.066, hy, hz - 0.042, 0.004, 0.022, 0.005, '#8a4a3a')
  for (const lado of [-1, 1]) bloco(hx + 0.035, hy + lado * 0.063, hz + 0.03, 0.035, 0.008, 0.035, V.cabelo)
  bloco(hx + 0.045, hy, hz + 0.058, 0.025, 0.066, 0.012, V.coque)
  for (const lado of [-1, 1]) {
    bloco(hx + 0.066, hy + lado * 0.029, hz + 0.012, 0.005, 0.024, 0.018, V.oculos)
    bloco(hx + 0.071, hy + lado * 0.029, hz + 0.012, 0.003, 0.016, 0.011, V.lente)
    bloco(hx + 0.02, hy + lado * 0.063, hz + 0.018, 0.045, 0.004, 0.004, V.oculos)
  }
  bloco(hx + 0.068, hy, hz + 0.016, 0.004, 0.008, 0.004, V.oculos)
  // Braço esquerdo atrás, na cintura; o direito segura a bengala à frente.
  bloco(-0.03, ginga - 0.11, z(0.38), 0.03, 0.028, 0.065, V.xale)
  bloco(-0.03, ginga - 0.11, z(0.3), 0.022, 0.022, 0.022, V.pele)
  const mao: [number, number, number] = [0.27 + passo * 0.02, 0.125, z(0.29) + golpe * 0.06]
  bloco(0.15, 0.115 + ginga * 0.5, z(0.41), 0.045, 0.03, 0.045, V.xale)
  bloco((0.15 + mao[0]) / 2 + 0.02, 0.12, (z(0.41) + mao[2]) / 2, 0.045, 0.028, 0.04, V.xale)
  bloco(mao[0], mao[1], mao[2], 0.024, 0.024, 0.024, V.pele)
  if (comBengala) {
    // Bengala: balança com o passo e, no golpe, sobe para a frente.
    const giro = girarY(mao[0], mao[2], -passo * 0.22 - golpe * 1.7)
    bloco(mao[0] + 0.01, mao[1], mao[2] / 2, 0.012, 0.012, mao[2] / 2, V.madeira, giro)
    bloco(mao[0] - 0.012, mao[1], mao[2] + 0.02, 0.032, 0.013, 0.013, V.cabo, giro)
  }
}

function pintarFaces(ctx: CanvasRenderingContext2D, faces: Face[], largura: number, altura: number, zbuf: Float32Array, atingido: number) {
  const alpha = ctx.globalAlpha
  faces.sort((a, b) => b.z - a.z)
  for (const { pontos, z, cor, luz } of faces) {
    const inicio = Math.max(0, Math.floor(Math.min(...pontos.map(p => p[0]))))
    const fim = Math.min(largura, Math.ceil(Math.max(...pontos.map(p => p[0]))))
    if (inicio >= fim) continue
    const faixas: [number, number][] = []
    let faixa = inicio
    for (let x = inicio; x <= fim; x++) {
      if (x < fim && zbuf[x] > z) continue
      if (x > faixa) faixas.push([faixa, x])
      faixa = x + 1
    }
    if (faixas.length === 0) continue
    const recortar = faixas.length !== 1 || faixas[0][0] !== inicio || faixas[0][1] !== fim
    if (recortar) {
      ctx.save()
      ctx.beginPath()
      for (const [x, limite] of faixas) ctx.rect(x, 0, limite - x, altura)
      ctx.clip()
    }
    ctx.beginPath()
    ctx.moveTo(pontos[0][0], pontos[0][1])
    for (const [x, y] of pontos.slice(1)) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = cor
    ctx.fill()
    ctx.fillStyle = '#000'
    ctx.globalAlpha = alpha * (1 - luz * Math.max(0.45, 1 - z / 22))
    ctx.fill()
    if (atingido > 0) {
      ctx.fillStyle = '#ff2020'
      ctx.globalAlpha = alpha * 0.75 * atingido
      ctx.fill()
    }
    if (recortar) ctx.restore()
    else ctx.globalAlpha = alpha
  }
}

export function desenharInimigo(
  ctx: CanvasRenderingContext2D, i: Inimigo, j: Jogador, agora: number,
  largura: number, altura: number, focal: number, zbuf: Float32Array,
  /** Linha do horizonte: desce quando o jogador olha para cima. */
  horizonte = altura / 2,
  /** 0..1: piscar vermelho do acerto (`intensidadeAcerto`). */
  atingido = 0,
  /** Escala vertical da projeção; `altura` fica só como altura da tela. */
  focalV = altura,
) {
  const base = altitude(i)
  const escala = STATS_INIMIGO[i.tipo].escala
  const fase = (i.passos ?? 0) * 16
  const passo = Math.sin(fase)
  const balanco = Math.abs(passo) * 0.045
  const faces: Face[] = []
  const bloco = criarBloco(i.x, i.y, i.ang ?? 0, escala, base, j, largura, focal, focalV, horizonte, faces)

  if (i.tipo === 'velhinha') {
    montarVelhinha(bloco, movVelhinha(i, agora), true)
  } else if (i.tipo === 'ovo') {
    // Ovo choco: casca empilhada que rola (balança de lado) com pavio piscando.
    const rolar = Math.sin(fase * 0.5) * 0.06
    const pisca = Math.sin(agora / 90) > 0.2
    const casca = pisca ? '#ffd7c2' : '#f4ead2'
    bloco(0, rolar, 0.12, 0.2, 0.2, 0.12, casca)
    bloco(0, rolar, 0.34, 0.25, 0.25, 0.12, casca)
    bloco(0, rolar, 0.55, 0.2, 0.2, 0.1, casca)
    bloco(0, rolar, 0.7, 0.12, 0.12, 0.06, casca)
    bloco(0.22, rolar - 0.05, 0.42, 0.035, 0.12, 0.012, '#3a2a1a')
    bloco(0.22, rolar + 0.06, 0.32, 0.035, 0.012, 0.09, '#3a2a1a')
    bloco(0, rolar, 0.8, 0.02, 0.02, 0.06, '#2a2a2a')
    bloco(0, rolar, 0.88, 0.035, 0.035, 0.03, pisca ? '#ff3b1f' : '#ffb841')
  } else if (i.tipo === 'urubu') {
    // Urubu: corpo preto, pescoço pelado cinza, asas abertas batendo.
    const bate = Math.sin(agora / 90 + i.id) * 0.22
    bloco(0, 0, 0.2, 0.26, 0.14, 0.11, '#1d1b1f')
    bloco(0.28, 0, 0.28, 0.07, 0.05, 0.07, '#8b8580')
    bloco(0.38, 0, 0.33, 0.08, 0.06, 0.06, '#a39a92')
    bloco(0.48, 0, 0.31, 0.05, 0.03, 0.025, '#e8d9b0')
    bloco(-0.3, 0, 0.2, 0.1, 0.12, 0.03, '#141215')
    for (const lado of [-1, 1]) {
      bloco(-0.02, lado * 0.36, 0.24 + bate, 0.18, 0.22, 0.025, '#2a272c')
      bloco(-0.06, lado * 0.66, 0.24 + bate * 2, 0.14, 0.12, 0.02, '#141215')
      bloco(0.43, lado * 0.045, 0.36, 0.015, 0.008, 0.015, '#ff3b1f')
    }
  } else if (i.tipo === 'rato') {
    // Rato: corpo baixo e comprido, orelhas, focinho rosa e rabo.
    const trote = Math.abs(passo) * 0.03
    bloco(0, 0, 0.14 + trote, 0.3, 0.13, 0.1, '#6d6460')
    bloco(0.34, 0, 0.15 + trote, 0.1, 0.09, 0.08, '#7b726d')
    bloco(0.46, 0, 0.13 + trote, 0.04, 0.035, 0.03, '#f29bb0')
    for (const lado of [-1, 1]) {
      bloco(0.3, lado * 0.09, 0.27 + trote, 0.03, 0.05, 0.05, '#f2b4c2')
      bloco(0.41, lado * 0.05, 0.19 + trote, 0.015, 0.008, 0.015, '#111')
      bloco(passo * lado * 0.08 + 0.15, lado * 0.1, 0.03, 0.04, 0.03, 0.03, '#4f4744')
      bloco(-passo * lado * 0.08 - 0.15, lado * 0.1, 0.03, 0.04, 0.03, 0.03, '#4f4744')
    }
    bloco(-0.45, Math.sin(fase * 0.5) * 0.08, 0.1, 0.16, 0.015, 0.015, '#e2a0ad')
  } else {
    const pal = PALETAS[i.tipo]
    const cabeca = pal.cabeca ?? pal.plumagem
    const tempoBicada = (agora - (i.ultimoAtaqueEm ?? -Infinity)) / 180
    const bicada = tempoBicada < 1 ? Math.sin(tempoBicada * Math.PI) * 0.13 : 0
    // Cuspidor e pintinho: cabeça proporcionalmente maior, para ler o tipo de longe.
    const cabecaGrande = i.tipo === 'pintinho' ? 1.35 : i.tipo === 'cuspidor' ? 1.15 : 1
    bloco(0, 0, 0.39 + balanco, 0.24, 0.19, 0.19, pal.plumagem)
    bloco(0.18 + bicada, 0, 0.66 + balanco, 0.13 * cabecaGrande, 0.12 * cabecaGrande, 0.16 * cabecaGrande, cabeca)
    if (i.tipo === 'cuspidor') {
      // Bico aberto: duas metades que abrem ao cuspir.
      const abre = 0.02 + bicada * 0.25
      bloco(0.36 + bicada, 0, 0.67 + balanco + abre, 0.1, 0.075, 0.025, pal.bico)
      bloco(0.36 + bicada, 0, 0.61 + balanco - abre, 0.1, 0.075, 0.025, pal.bico)
    } else {
      bloco(0.33 + bicada, 0, 0.64 + balanco, 0.09, 0.075, 0.045, pal.bico)
    }
    if (!pal.semCrista) bloco(0.18 + bicada, 0, 0.83 + balanco, pal.caudaGrande ? 0.15 : 0.1, 0.045, pal.caudaGrande ? 0.1 : 0.06, pal.crista)
    if (pal.barbela) bloco(0.3 + bicada, 0, 0.52 + balanco, 0.03, 0.03, 0.09, pal.barbela)
    if (pal.leque) {
      for (const k of [-2, -1, 0, 1, 2]) bloco(-0.3, k * 0.13, 0.62 + Math.cos(k * 0.6) * 0.14, 0.04, 0.07, 0.22, k % 2 === 0 ? pal.leque : pal.asa)
    } else {
      bloco(-0.26, 0, 0.51, 0.11, pal.caudaGrande ? 0.3 : 0.12, pal.caudaGrande ? 0.24 : 0.09, pal.plumagem)
    }
    if (pal.lenco) {
      bloco(0.15 + bicada, 0, 0.84 + balanco, 0.15, 0.14, 0.05, pal.lenco)
      bloco(0.02 + bicada, 0, 0.74 + balanco, 0.04, 0.05, 0.08, pal.lenco)
    }
    if (pal.armadura) {
      bloco(0.02, 0, 0.4 + balanco, 0.26, 0.21, 0.12, pal.armadura)
      bloco(0.18 + bicada, 0, 0.8 + balanco, 0.14, 0.13, 0.05, pal.armadura)
    }
    for (const lado of [-1, 1]) {
      bloco(0.23 + bicada + (cabecaGrande - 1) * 0.08, lado * 0.12 * cabecaGrande, 0.73 + balanco, 0.028, 0.009, 0.03 * cabecaGrande, '#1c1716')
      bloco(-0.03, lado * 0.18, 0.39 + balanco + passo * lado * 0.075, 0.14, 0.06, 0.1, pal.armadura ?? pal.asa)
      bloco(passo * lado * 0.09, lado * 0.09, 0.12 + Math.max(0, passo * lado) * 0.08, 0.037, 0.034, 0.12, pal.pernas)
    }
  }

  pintarFaces(ctx, faces, largura, altura, zbuf, atingido)
}

export interface CabecaNaTela { x: number; y: number; z: number; raio: number }

/**
 * Centro da cabeça do modelo na tela, para colar a foto como rosto. Segue as
 * mesmas posições do `desenharInimigo` (passo, bicada, cabeça maior do
 * pintinho e do cuspidor). `raio` já vem um pouco maior que a cabeça, para a
 * foto ler de longe. null = atrás do jogador.
 */
export function projetarCabeca(
  i: Inimigo, j: Jogador, largura: number, altura: number, focal: number, horizonte: number, agora: number,
): CabecaNaTela | null {
  const escala = STATS_INIMIGO[i.tipo].escala
  const fase = (i.passos ?? 0) * 16
  const balanco = Math.abs(Math.sin(fase)) * 0.045
  let local: [number, number, number, number]
  if (i.tipo === 'velhinha') {
    const [hx, hy, hz] = cabecaVelhinha(movVelhinha(i, agora))
    local = [hx, hy, hz, 0.095]
  } else if (i.tipo === 'ovo') local = [0.1, Math.sin(fase * 0.5) * 0.06, 0.5, 0.2]
  else if (i.tipo === 'urubu') local = [0.4, 0, 0.33, 0.13]
  else if (i.tipo === 'rato') local = [0.38, 0, 0.17, 0.12]
  else {
    const tempoBicada = (agora - (i.ultimoAtaqueEm ?? -Infinity)) / 180
    const bicada = tempoBicada < 1 ? Math.sin(tempoBicada * Math.PI) * 0.13 : 0
    const cabecaGrande = i.tipo === 'pintinho' ? 1.35 : i.tipo === 'cuspidor' ? 1.15 : 1
    local = [0.3 + bicada, 0, 0.68 + balanco, 0.19 * cabecaGrande]
  }
  const [x, y, z, r] = local
  const ang = i.ang ?? 0
  const frente = x * escala
  const lado = y * escala
  const dx = i.x - j.x + frente * Math.cos(ang) - lado * Math.sin(ang)
  const dy = i.y - j.y + frente * Math.sin(ang) + lado * Math.cos(ang)
  const ca = Math.cos(j.ang)
  const sa = Math.sin(j.ang)
  const profundidade = dx * ca + dy * sa
  if (profundidade <= 0.15) return null
  const inv = 1 / profundidade
  return {
    x: largura / 2 + (dy * ca - dx * sa) * focal * inv,
    y: horizonte + (0.5 - altitude(i) - z * escala) * altura * inv,
    z: profundidade,
    raio: r * escala * altura * inv,
  }
}

export interface QuedaVelhinha { x: number; y: number; ang: number; inicio: number }

/**
 * Cena da queda: escadinha que brota sob a velhinha, tropeço, bengala voando,
 * rolada degrau por degrau, de bruços no pé da escada e some no fim.
 */
export function desenharQueda(
  ctx: CanvasRenderingContext2D, q: QuedaVelhinha, j: Jogador, agora: number,
  largura: number, altura: number, focal: number, zbuf: Float32Array, horizonte = altura / 2, focalV = altura,
) {
  const pose = poseDaQueda(agora - q.inicio)
  if (pose.alpha <= 0) return
  const faces: Face[] = []
  const bloco = criarBloco(q.x, q.y, q.ang, STATS_INIMIGO.velhinha.escala, 0, j, largura, focal, focalV, horizonte, faces)

  // Escada: patamar de pedra e degraus de madeira, com a quina escura.
  const largEscada = 0.24
  const alturaDe = (k: number) => ALTURA_DEGRAU * (DEGRAUS - k) * pose.escada
  for (let k = 0; k < DEGRAUS; k++) {
    const x0 = k === 0 ? FUNDO_PATAMAR : BORDA_PATAMAR + PROF_DEGRAU * (k - 1)
    const x1 = k === 0 ? BORDA_PATAMAR : x0 + PROF_DEGRAU
    const h = alturaDe(k)
    if (h <= 0.002) continue
    bloco((x0 + x1) / 2, 0, h / 2, (x1 - x0) / 2, largEscada, h / 2, k === 0 ? '#8d867b' : k === 1 ? '#8a5f39' : '#7a5232')
    bloco(x1 - 0.012, 0, h - 0.006, 0.012, largEscada + 0.004, 0.008, '#4a3220')
  }

  const centro = 0.1 + 0.2 * Math.abs(Math.cos(pose.inclinacao))
  const gira = girarY(0, QUADRIL_Z - 0.03, pose.inclinacao)
  const sobe = pose.alturaDegrau + pose.pulo + centro - (QUADRIL_Z - 0.03)
  const corpo: Transf = p => {
    const [x, y, z] = gira(p)
    return [x + pose.deslocamento, y, z + sobe]
  }
  const blocoCorpo: Bloco = (x, y, z, lx, ly, lz, cor, tf) =>
    bloco(x, y, z, lx, ly, lz, cor, tf ? p => corpo(tf(p)) : corpo)
  montarVelhinha(blocoCorpo, { passo: 0, ginga: 0, balanco: 0, golpe: 0 }, !pose.bengala.solta)

  if (pose.bengala.solta) {
    const { x, z, giro } = pose.bengala
    const meia = 0.15
    const cz = z + meia * Math.abs(Math.cos(giro)) + 0.012
    const tf = girarY(x, cz, giro)
    bloco(x, 0.18, cz, 0.012, 0.012, meia, VELHINHA.madeira, tf)
    bloco(x - 0.02, 0.18, cz + meia, 0.032, 0.013, 0.013, VELHINHA.cabo, tf)
  }

  const alpha = ctx.globalAlpha
  ctx.globalAlpha = alpha * pose.alpha
  pintarFaces(ctx, faces, largura, altura, zbuf, 0)
  ctx.globalAlpha = alpha
}
