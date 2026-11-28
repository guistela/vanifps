/**
 * Frase da música da Caçada Insana como dado puro: 8 compassos de
 * semicolcheias em Mi frígio, riff de power chord grave com chug abafado.
 * Composição original; o áudio é montado em arcadeSfx.
 */

export const BPM_CACADA = 140
export const PASSOS_POR_COMPASSO = 16
export const DURACAO_PASSO_CACADA = 60 / BPM_CACADA / 4

const MI2 = 82.41
const MI1 = MI2 / 2

export interface NotaRiff { freq: number; passos: number; abafado: boolean }
export interface PassoCacada {
  riff: NotaRiff | null
  baixo: { freq: number; passos: number } | null
  bumbo: boolean
  caixa: boolean
}

// x = chug abafado na tônica · . = pausa · - = sustenta a nota anterior.
const SEMITOM: Record<string, number> = { x: 0, e: 0, f: 1, g: 3, a: 5, b: 6, B: 7, c: 8, D: -2 }
const COMPASSOS = [
  'x.xxx.xxg--.x.f-',
  'x.xxx.xxb--.a-g-',
  'x.xxx.xxg--.x.f-',
  'c--.b--.a-g-f-x.',
  'e---x.x.f---x.x.',
  'g---x.x.b-a-g-f-',
  'e---x.x.f---x.x.',
  'D-e-f-g-b---xxxx',
]

const freq = (base: number, semitom: number) => base * 2 ** (semitom / 12)

function montaFrase(): PassoCacada[] {
  const letras = COMPASSOS.join('')
  const ultimoCompasso = COMPASSOS.length - 1
  return [...letras].map((ch, i) => {
    const compasso = Math.floor(i / PASSOS_POR_COMPASSO)
    const pos = i % PASSOS_POR_COMPASSO
    let riff: NotaRiff | null = null
    let baixo: PassoCacada['baixo'] = null
    if (ch in SEMITOM) {
      let passos = 1
      while (letras[i + passos] === '-') passos++
      const s = SEMITOM[ch]
      riff = { freq: freq(MI2, s), passos, abafado: ch === 'x' }
      if (ch !== 'x') baixo = { freq: freq(MI1, s), passos }
      else if (pos % 2 === 0) baixo = { freq: MI1, passos: 2 }
    }
    const bumbo = pos === 0 || ch === 'x' || (compasso >= 4 && pos === 8)
    const caixa = pos === 4 || pos === 12 || (compasso === ultimoCompasso && pos >= 13)
    return { riff, baixo, bumbo, caixa }
  })
}

export const FRASE_CACADA: readonly PassoCacada[] = montaFrase()

export function passoCacada(indice: number): PassoCacada {
  const n = FRASE_CACADA.length
  return FRASE_CACADA[((indice % n) + n) % n]
}
