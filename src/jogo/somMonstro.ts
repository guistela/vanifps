import type { Inimigo, Jogador, TipoInimigo } from './cacadaLogica'
import type { ConfigsMonstros } from '../midia/monstros'
import type { AudioMidia, FotoMidia, Midia } from '../midia/tipos'

export interface MidiaMonstro {
  foto: FotoMidia | null
  somVivo: AudioMidia | null
  intervaloMs: number
  somMorte: AudioMidia | null
  /** Sem doc em `monstros`: o jogo segue o sorteio de foto e o `quemFala`. */
  configurado: boolean
}

export const DIST_SOM_VIVO = 8

/** Config do tipo resolvida na biblioteca. Mídia apagada vira nulo só naquele item. */
export function midiaDoMonstro(tipo: TipoInimigo, configs: ConfigsMonstros, midia: Midia): MidiaMonstro {
  // 'chefe' é o Galo Gigante antigo: segue a config dele.
  const cfg = configs[tipo === 'chefe' ? 'galoGigante' : tipo]
  if (!cfg) return { foto: null, somVivo: null, intervaloMs: 3000, somMorte: null, configurado: false }
  const audio = (id: string | null) => (id ? midia.audios.find(a => a.id === id) ?? null : null)
  return {
    foto: cfg.fotoId ? midia.fotos.find(f => f.id === cfg.fotoId) ?? null : null,
    somVivo: audio(cfg.somVivoId),
    intervaloMs: cfg.intervaloSeg * 1000,
    somMorte: audio(cfg.somMorteId),
    configurado: true,
  }
}

/** Vivo, perto e com o intervalo vencido (ou nunca tocou). */
export function somVivoDevido(
  inimigo: Pick<Inimigo, 'x' | 'y' | 'vida'>,
  jogador: Pick<Jogador, 'x' | 'y'>,
  ultimoSomEm: number | undefined,
  intervaloMs: number,
  agora: number,
  distanciaMax = DIST_SOM_VIVO,
): boolean {
  if (inimigo.vida <= 0) return false
  if (Math.hypot(inimigo.x - jogador.x, inimigo.y - jogador.y) > distanciaMax) return false
  return ultimoSomEm === undefined || agora - ultimoSomEm >= intervaloMs
}

/** Quem pode começar agora: mais perto primeiro, sem passar de `max` tocando juntos. */
export function escolherSonsVivos(candidatos: readonly { id: number; dist: number }[], tocandoAgora: number, max = 2): number[] {
  const vagas = Math.max(0, max - tocandoAgora)
  return [...candidatos].sort((a, b) => a.dist - b.dist).slice(0, vagas).map(c => c.id)
}

/** Fala, som de vivo e som de morte passam todos por aqui. */
export function somDeMonstroLiberado({ falas, mudo, volume }: { falas: boolean; mudo: boolean; volume: number }): boolean {
  return falas && !mudo && volume > 0
}
