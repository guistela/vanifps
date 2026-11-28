// Firestore grátis, sem Storage: a mídia vai inteira no documento (limite de 1 MiB).
// As regras repetem estes tetos; mexeu aqui, mexa em firestore.rules.
export const FOTO_LADO_MAX = 256
export const FOTO_QUALIDADE = 0.8
export const FOTO_MAX_CHARS = 90_000
export const AUDIO_MAX_SEGUNDOS = 20
export const AUDIO_MAX_CHARS = 900_000

export function erroFoto(dataUrl: string): string | null {
  if (!dataUrl.startsWith('data:image/')) return 'Arquivo não é imagem.'
  if (dataUrl.length > FOTO_MAX_CHARS) return 'Foto grande demais, mesmo comprimida. Use outra.'
  return null
}

export function erroAudio(dataUrl: string, segundos: number): string | null {
  if (!dataUrl.startsWith('data:audio/')) return 'Arquivo não é áudio.'
  if (!Number.isFinite(segundos) || segundos <= 0) return 'Não deu para ler a duração do áudio.'
  if (segundos > AUDIO_MAX_SEGUNDOS + 0.5) return `Áudio longo demais. Máximo: ${AUDIO_MAX_SEGUNDOS} s.`
  if (dataUrl.length > AUDIO_MAX_CHARS) return 'Áudio pesado demais. Grave um trecho mais curto.'
  return null
}

/** Lado maior limitado a `max`, mantendo a proporção. Nunca amplia. */
export function dimensoesReduzidas(w: number, h: number, max = FOTO_LADO_MAX): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}
