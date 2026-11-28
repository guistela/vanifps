import { STATS_INIMIGO, altitude, type Inimigo, type Jogador, type TipoInimigo } from './cacadaLogica'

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

export const PALETAS: Record<Exclude<TipoInimigo, 'ovo' | 'urubu' | 'rato'>, Paleta> = {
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
  const ang = i.ang ?? 0
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const ca = Math.cos(j.ang)
  const sa = Math.sin(j.ang)
  const faces: { pontos: Ponto[]; z: number; cor: string; luz: number }[] = []
  const bloco = (x: number, y: number, z: number, lx: number, ly: number, lz: number, cor: string) => {
    const vertices = CANTOS.map(([a, b, d]): Ponto => {
      const frente = (x + a * lx) * escala
      const lado = (y + b * ly) * escala
      const dx = i.x - j.x + frente * c - lado * s
      const dy = i.y - j.y + frente * s + lado * c
      const profundidade = dx * ca + dy * sa
      const inv = 1 / Math.max(0.1, profundidade)
      return [
        largura / 2 + (dy * ca - dx * sa) * focal * inv,
        horizonte + (0.5 - base - (z + d * lz) * escala) * focalV * inv,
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

  if (i.tipo === 'ovo') {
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
  if (i.tipo === 'ovo') local = [0.1, Math.sin(fase * 0.5) * 0.06, 0.5, 0.2]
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
