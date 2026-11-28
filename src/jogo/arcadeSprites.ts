/**
 * Sprites de emoji em canvas, com cache.
 *
 * Desenhar emoji direto no canvas a cada quadro custa caro; aqui cada um vira
 * um canvas pequeno reaproveitado.
 */

// fillText de emoji com shadowBlur por frame derruba o FPS com dezenas de
// inimigos na tela — pré-renderiza cada (emoji, tamanho, halo) uma única vez
// e desenha via drawImage. Tamanhos quantizados p/ manter o cache pequeno.
const emojiSpriteCache = new Map<string, HTMLCanvasElement>()

export function emojiSprite(emoji: string, size: number, glow?: string): HTMLCanvasElement | null {
  const key = `${emoji}|${size}|${glow ?? ''}`
  const hit = emojiSpriteCache.get(key)
  if (hit) return hit
  const pad = glow ? Math.ceil(size * 0.75) : Math.ceil(size * 0.3)
  const dim = Math.ceil(size + pad * 2)
  const c = document.createElement('canvas')
  c.width = dim
  c.height = dim
  const g = c.getContext('2d')
  if (!g) return null
  const half = dim / 2
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `${size}px serif`
  if (glow) {
    // Disco de contraste atrás do glyph (o serif fica apagado sozinho)
    g.fillStyle = 'rgba(10,10,14,0.85)'
    g.beginPath()
    g.arc(half, half, size * 0.6, 0, Math.PI * 2)
    g.fill()
    g.shadowColor = glow
    g.shadowBlur = size * 0.5
    g.fillText(emoji, half, half)
    // Segunda passada sem sombra reforça o preenchimento (fica opaco)
    g.shadowBlur = 0
    g.fillText(emoji, half, half)
  } else {
    g.fillText(emoji, half, half)
  }
  emojiSpriteCache.set(key, c)
  return c
}

export function drawEmoji(ctx: CanvasRenderingContext2D, emoji: string, cx: number, cy: number, size: number) {
  const s = emojiSprite(emoji, Math.max(1, Math.round(size)))
  if (s) ctx.drawImage(s, cx - s.width / 2, cy - s.height / 2)
}

// Emoji de inimigo com disco de fundo + halo, pra ler como sólido.
export function drawEnemyEmoji(ctx: CanvasRenderingContext2D, emoji: string, cx: number, cy: number, size: number, glow: string) {
  const s = emojiSprite(emoji, Math.max(1, Math.round(size)), glow)
  if (s) ctx.drawImage(s, cx - s.width / 2, cy - s.height / 2)
}
