import { indiceDoClipe } from './fotosInimigo'
import { ganhoPorDistancia, panPorAngulo } from './falas'

export interface Vozes {
  /** Decodifica os clipes uma vez por contexto. Chamar depois do gesto que liga o áudio. */
  preparar: (ctx: AudioContext, clipes: readonly { id: string; dataUrl: string }[]) => void
  temClipes: () => boolean
  ocupada: () => boolean
  /** Toca o clipe do inimigo. Devolve false se não tocou (sem clipe, ocupado, mudo). */
  falar: (idInimigo: number, distancia: number, angRelativo: number, volume: number) => boolean
  parar: () => void
}

export function criarVozes(): Vozes {
  let ctx: AudioContext | null = null
  let buffers: AudioBuffer[] = []
  let preparadoPara = ''
  let atual: AudioBufferSourceNode | null = null

  return {
    preparar(novo, clipes) {
      const chave = clipes.map(c => c.id).join('|')
      if (ctx === novo && preparadoPara === chave) return
      ctx = novo
      preparadoPara = chave
      buffers = []
      const lote: (AudioBuffer | null)[] = new Array(clipes.length).fill(null)
      let pendentes = clipes.length
      clipes.forEach((c, k) => {
        void fetch(c.dataUrl)
          .then(r => r.arrayBuffer())
          .then(ab => novo.decodeAudioData(ab))
          .then(b => { lote[k] = b }, () => { /* clipe ilegível: fica de fora */ })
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
        const fonte = ctx.createBufferSource()
        fonte.buffer = buffers[k]
        const ganho = ctx.createGain()
        ganho.gain.value = volume * ganhoPorDistancia(distancia)
        const pan = ctx.createStereoPanner()
        pan.pan.value = panPorAngulo(angRelativo)
        fonte.connect(ganho).connect(pan).connect(ctx.destination)
        fonte.onended = () => { if (atual === fonte) atual = null }
        atual = fonte
        fonte.start()
        return true
      } catch {
        atual = null
        return false
      }
    },
    parar() {
      try { atual?.stop() } catch { /* já parou */ }
      atual = null
    },
  }
}
