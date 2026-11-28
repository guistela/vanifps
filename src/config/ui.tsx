import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { gravarAudio, type Gravacao } from '../midia/captura'
import { AUDIO_MAX_SEGUNDOS } from '../midia/limites'
import type { AudioMidia, FotoMidia, Midia, TipoFoto } from '../midia/tipos'
import type { ConfigMonstro, ConfigsMonstros } from '../midia/monstros'
import type { ConfigEfeitos } from '../midia/efeitos'
import { STATS_INIMIGO, ehChefe, type TipoInimigo } from '../jogo/cacadaLogica'

export const COR = { fundo: '#0a0a0a', cartao: '#141414', linha: '#2a2a2a', texto: '#fff', apagado: '#aaa', erro: '#ef4444', ok: '#22c55e', destaque: '#38bdf8' }

export const botao: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 10,
  border: `1px solid ${COR.linha}`, background: COR.cartao, color: COR.texto, fontSize: 14, fontWeight: 700,
  cursor: 'pointer', fontFamily: 'inherit',
}
export const cartao: CSSProperties = { background: COR.cartao, border: `1px solid ${COR.linha}`, borderRadius: 12, padding: 14, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }

/** O que as abas pedem à tela: ler, gravar e avisar. No demo, tudo fica em memória. */
export interface Acoes {
  midia: Midia
  monstros: ConfigsMonstros
  ocupado: boolean
  avisar: (texto: string, erro?: boolean) => void
  /** Comprime, valida e salva. Devolve o id novo, ou null se recusou. */
  enviarFoto: (arquivo: File, tipo: TipoFoto) => Promise<string | null>
  guardarAudio: (blob: Blob, nome: string) => Promise<string | null>
  apagarFoto: (f: FotoMidia) => Promise<void>
  apagarAudio: (a: AudioMidia) => Promise<void>
  salvarMonstro: (tipo: TipoInimigo, cfg: ConfigMonstro) => Promise<void>
  limparMonstro: (tipo: TipoInimigo) => Promise<void>
  efeitos: ConfigEfeitos
  /** null volta ao som padrão (sintetizado). */
  salvarSomArrancaOlho: (somId: string | null) => Promise<void>
}

export function tocar(dataUrl: string, aoFalhar: () => void) {
  void new Audio(dataUrl).play().catch(aoFalhar)
}

export function ArquivoBotao({ rotulo, icone, accept, capture, desativado, onArquivo, estilo }: {
  rotulo: string; icone: ReactNode; accept: string; capture?: boolean; desativado: boolean
  onArquivo: (f: File | undefined) => void; estilo?: CSSProperties
}) {
  return (
    <label style={{ ...botao, ...estilo, opacity: desativado ? 0.5 : 1, pointerEvents: desativado ? 'none' : 'auto' }}>
      {icone} {rotulo}
      <input
        type="file" accept={accept} {...(capture ? { capture: 'environment' as const } : {})}
        style={{ display: 'none' }} disabled={desativado}
        onChange={ev => { onArquivo(ev.target.files?.[0]); ev.target.value = '' }}
      />
    </label>
  )
}

/** Gravação do microfone com contador. `aoGravar` recebe o blob e um nome com a hora. */
export function useGravacao(aoGravar: (blob: Blob, nome: string) => void, aoErro: (msg: string) => void) {
  const [gravando, setGravando] = useState<{ inicio: number } | null>(null)
  const [agora, setAgora] = useState(0)
  const ref = useRef<Gravacao | null>(null)

  useEffect(() => {
    if (!gravando) return
    const t = window.setInterval(() => setAgora(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [gravando])

  useEffect(() => () => ref.current?.parar(), [])

  const alternar = async () => {
    if (ref.current) { ref.current.parar(); return }
    try {
      const inicio = Date.now()
      ref.current = await gravarAudio(blob => {
        ref.current = null
        setGravando(null)
        const hora = new Date(inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        aoGravar(blob, `Gravação ${hora}`)
      }, aoErro)
      setGravando({ inicio })
      setAgora(inicio)
    } catch {
      aoErro('Sem acesso ao microfone.')
    }
  }

  const segundos = gravando ? Math.min(AUDIO_MAX_SEGUNDOS, Math.floor((agora - gravando.inicio) / 1000)) : 0
  return { gravando: !!gravando, segundos, alternar }
}

/** Tipos na lista da config. 'chefe' é legado: usa a config do Galo Gigante. */
export const TIPOS_CONFIG = (Object.keys(STATS_INIMIGO) as TipoInimigo[]).filter(t => t !== 'chefe')

export function nomeMonstro(tipo: TipoInimigo): string {
  const nome = STATS_INIMIGO[tipo].nome
  return ehChefe(tipo) ? `Chefe: ${nome}` : nome
}
