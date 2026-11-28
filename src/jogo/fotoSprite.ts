import type { CabecaNaTela } from './cacadaModelo'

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
 * Foto como rosto: desenhada sobre a cabeça do modelo 3D, sempre de frente,
 * cortada coluna a coluna pelo z-buffer das paredes.
 */
export function desenharFotoNaCabeca(
  ctx: CanvasRenderingContext2D, cab: CabecaNaTela, largura: number, zbuf: Float32Array,
  atingido: number, sprite: HTMLCanvasElement,
) {
  const tam = cab.raio * 2
  const x0 = Math.max(0, Math.floor(cab.x - cab.raio))
  const x1 = Math.min(largura - 1, Math.ceil(cab.x + cab.raio))
  if (x0 > x1 || tam < 1) return
  const img = atingido > 0 ? tingido(sprite, atingido) : sprite
  const topo = cab.y - cab.raio
  let inicio = -1
  for (let x = x0; x <= x1 + 1; x++) {
    const visivel = x <= x1 && zbuf[x] > cab.z
    if (visivel && inicio < 0) inicio = x
    if (!visivel && inicio >= 0) {
      const sx = ((inicio - (cab.x - cab.raio)) / tam) * img.width
      const sw = ((x - inicio) / tam) * img.width
      ctx.drawImage(img, sx, 0, sw, img.height, inicio, topo, x - inicio, tam)
      inicio = -1
    }
  }
}
