import { indiceDoClipe } from './fotosInimigo'
import { ganhoPorDistancia, panPorAngulo } from './falas'

export interface Vozes {
  /** Decodifica os clipes uma vez por contexto. Chamar depois do gesto que liga o áudio. */
  preparar: (ctx: AudioContext, clipes: readonly { id: string; dataUrl: string }[]) => void
  temClipes: () => boolean
  ocupada: () => boolean
  /** Toca o clipe do inimigo. Devolve false se não tocou (sem clipe, ocupado, mudo). */
  falar: (idInimigo: number, distancia: number, angRelativo: number, volume: number) => boolean
  /**
   * Toca um clipe da biblioteca pelo id, fora da fila de falas (pode sobrepor).
   * `aoTerminar` roda quando acaba ou é parado. Devolve false se não tocou.
   */
  tocarSom: (idAudio: string, distancia: number, angRelativo: number, volume: number, alcance: number, aoTerminar: () => void) => boolean
  parar: () => void
}

export function criarVozes(): Vozes {
  let ctx: AudioContext | null = null
  let buffers: AudioBuffer[] = []
  let preparadoPara = ''
  let atual: AudioBufferSourceNode | null = null
  let porId = new Map<string, AudioBuffer>()
  const soltos = new Set<AudioBufferSourceNode>()

  const montar = (c: AudioContext, buffer: AudioBuffer, volume: number, ganhoDist: number, angRelativo: number) => {
    const fonte = c.createBufferSource()
    fonte.buffer = buffer
    const ganho = c.createGain()
    ganho.gain.value = volume * ganhoDist
    const pan = c.createStereoPanner()
    pan.pan.value = panPorAngulo(angRelativo)
    fonte.connect(ganho).connect(pan).connect(c.destination)
    return fonte
  }

  return {
    preparar(novo, clipes) {
      const chave = clipes.map(c => c.id).join('|')
      if (ctx === novo && preparadoPara === chave) return
      ctx = novo
      preparadoPara = chave
      buffers = []
      porId = new Map()
      const lote: (AudioBuffer | null)[] = new Array(clipes.length).fill(null)
      let pendentes = clipes.length
      clipes.forEach((c, k) => {
        void fetch(c.dataUrl)
          .then(r => r.arrayBuffer())
          .then(ab => novo.decodeAudioData(ab))
          .then(b => { lote[k] = b; if (ctx === novo && preparadoPara === chave) porId.set(c.id, b) }, () => { /* clipe ilegível: fica de fora */ })
          .finally(() => {
            pendentes -= 1
            // A ordem estável importa: o mesmo inimigo sempre fala o mesmo clipe.
            if (pendentes === 0 && ctx === novo && preparadoPara === chave) buffers = lote.filter((b): b is AudioBuffer => b !== null)
          })
      })
    },
    temClipes: () => buffers.length > 0,
    ocupada: () => atual !== null,
    falar(idInimigo, distancia, angRelativo, volume) {
      if (!ctx || atual || volume <= 0) return false
      const k = indiceDoClipe(idInimigo, buffers.length)
      if (k === null) return false
      try {
        const fonte = montar(ctx, buffers[k], volume, ganhoPorDistancia(distancia), angRelativo)
        fonte.onended = () => { if (atual === fonte) atual = null }
        atual = fonte
        fonte.start()
        return true
      } catch {
        atual = null
        return false
      }
    },
    tocarSom(idAudio, distancia, angRelativo, volume, alcance, aoTerminar) {
      const buffer = porId.get(idAudio)
      if (!ctx || !buffer || volume <= 0) return false
      try {
        const fonte = montar(ctx, buffer, volume, ganhoPorDistancia(distancia, alcance), angRelativo)
        soltos.add(fonte)
        fonte.onended = () => { if (soltos.delete(fonte)) aoTerminar() }
        fonte.start()
        return true
      } catch {
        return false
      }
    },
    parar() {
      try { atual?.stop() } catch { /* já parou */ }
      atual = null
      for (const f of soltos) { try { f.stop() } catch { /* já parou */ } }
    },
  }
}
