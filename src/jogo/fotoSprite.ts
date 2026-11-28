import { STATS_INIMIGO, alturaCorpo, altitude, difAngulo, ehChefe, type Inimigo, type Jogador } from './cacadaLogica'

const LADO_SPRITE = 128
const ANEL = 10

/**
 * Decodifica cada foto uma vez e recorta num círculo com anel escuro grosso.
 * Foto que falha some do mapa: o inimigo cai no modelo 3D.
 */
export async function prepararFotos(fotos: readonly { id: string; dataUrl: string }[]): Promise<Map<string, HTMLCanvasElement>> {
  const saida = new Map<string, HTMLCanvasElement>()
  await Promise.all(fotos.map(async f => {
    try {
      const img = new Image()
      img.src = f.dataUrl
      await img.decode()
      saida.set(f.id, recorteCircular(img))
    } catch { /* foto corrompida: ignora */ }
  }))
  return saida
}

function recorteCircular(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = LADO_SPRITE
  const g = c.getContext('2d')!
  const meio = LADO_SPRITE / 2
  const raio = meio - ANEL
  const lado = Math.min(img.naturalWidth, img.naturalHeight)
  g.save()
  g.beginPath()
  g.arc(meio, meio, raio, 0, Math.PI * 2)
  g.clip()
  // Recorte central quadrado: a foto preenche o círculo sem distorcer.
  g.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, ANEL, ANEL, raio * 2, raio * 2)
  g.restore()
  g.lineWidth = ANEL
  g.strokeStyle = '#111'
  g.beginPath()
  g.arc(meio, meio, meio - ANEL / 2, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2
  g.strokeStyle = '#3a3a3a'
  g.beginPath()
  g.arc(meio, meio, meio - 1, 0, Math.PI * 2)
  g.stroke()
  return c
}

/** Canvas de trabalho para o piscar vermelho: tingir só os pixels da foto, não o quadrado. */
let tinta: HTMLCanvasElement | null = null
function tingido(sprite: HTMLCanvasElement, atingido: number): HTMLCanvasElement {
  tinta ??= document.createElement('canvas')
  tinta.width = sprite.width
  tinta.height = sprite.height
  const g = tinta.getContext('2d')!
  g.clearRect(0, 0, tinta.width, tinta.height)
  g.globalCompositeOperation = 'source-over'
  g.drawImage(sprite, 0, 0)
  g.globalCompositeOperation = 'source-atop'
  g.fillStyle = `rgba(255,32,32,${0.75 * atingido})`
  g.fillRect(0, 0, tinta.width, tinta.height)
  g.globalCompositeOperation = 'source-over'
  return tinta
}

/**
 * Billboard estilo Doom: a foto sempre de frente, base no chão (ou na altitude
 * do voador), cortada coluna a coluna pelo z-buffer das paredes.
 */
export function desenharInimigoFoto(
  ctx: CanvasRenderingContext2D, i: Inimigo, j: Jogador, agora: number,
  largura: number, altura: number, focal: number, zbuf: Float32Array,
  horizonte: number, atingido: number, sprite: HTMLCanvasElement,
) {
  const ang = difAngulo(Math.atan2(i.y - j.y, i.x - j.x), j.ang)
  const perp = Math.hypot(i.x - j.x, i.y - j.y) * Math.cos(ang)
  if (perp <= 0.15) return
  const alturaParede = altura / perp
  const chefe = ehChefe(i.tipo)
  // Diâmetro em unidades de parede: segue o tamanho do bicho, com piso para o rato ler de longe.
  const diametro = Math.max(0.42, Math.min(alturaCorpo(i.tipo), 0.9 * STATS_INIMIGO[i.tipo].escala)) * (chefe ? 1.2 : 1)
  const tam = alturaParede * diametro
  const bob = Math.abs(Math.sin((i.passos ?? 0) * 16)) * 0.04 * alturaParede + (altitude(i) > 0 ? Math.sin(agora / 160 + i.id) * 0.03 * alturaParede : 0)
  const cx = largura / 2 + Math.tan(ang) * focal
  const topo = horizonte + alturaParede / 2 - altitude(i) * alturaParede - tam - bob
  const x0 = Math.max(0, Math.floor(cx - tam / 2))
  const x1 = Math.min(largura - 1, Math.ceil(cx + tam / 2))
  if (x0 > x1) return
  const img = atingido > 0 ? tingido(sprite, atingido) : sprite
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
