import { useState } from 'react'
import { Camera, ImagePlus, Mic, Play, Square, Trash2, Upload } from 'lucide-react'
import { AUDIO_MAX_SEGUNDOS } from '../midia/limites'
import { monstrosQueUsam } from '../midia/monstros'
import type { TipoFoto } from '../midia/tipos'
import { ArquivoBotao, COR, botao, cartao, nomeMonstro, tocar, useGravacao, type Acoes } from './ui'

/** Fotos e áudios soltos. Os monstros escolhem daqui. */
export default function ConfigBiblioteca({ acoes }: { acoes: Acoes }) {
  const { midia, monstros, ocupado, avisar } = acoes
  const [tipoFoto, setTipoFoto] = useState<TipoFoto>('comum')
  const grav = useGravacao((blob, nome) => void acoes.guardarAudio(blob, nome), msg => avisar(msg, true))

  /** Mídia em uso: lista quem usa. Confirmar tira a referência desses monstros antes de apagar. */
  const confirmarApagar = (id: string, rotulo: string) => {
    const usam = monstrosQueUsam(id, monstros)
    const msg = usam.length
      ? `${rotulo} em uso por: ${usam.map(nomeMonstro).join(', ')}.\nApagar mesmo assim? Esses monstros voltam ao padrão nesse item.`
      : `Apagar ${rotulo.toLowerCase()}?`
    return confirm(msg)
  }

  return (
    <>
      <section style={cartao}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Fotos ({midia.fotos.length})</h2>
        <div style={{ fontSize: 13, color: COR.apagado }}>Monstro sem foto própria sorteia daqui. Chefe prefere as fotos "Chefe".</div>
        <div style={{ display: 'flex', gap: 8 }} role="radiogroup" aria-label="Tipo da foto">
          {(['comum', 'chefe'] as const).map(t => (
            <button key={t} type="button" role="radio" aria-checked={tipoFoto === t} onClick={() => setTipoFoto(t)}
              style={{ ...botao, flex: 1, justifyContent: 'center', borderColor: tipoFoto === t ? COR.destaque : COR.linha }}>
              {t === 'comum' ? 'Comum' : 'Chefe'}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ArquivoBotao rotulo="Galeria" icone={<ImagePlus size={18} />} accept="image/*" desativado={ocupado}
            onArquivo={f => { if (f) void acoes.enviarFoto(f, tipoFoto) }} />
          <ArquivoBotao rotulo="Câmera" icone={<Camera size={18} />} accept="image/*" capture desativado={ocupado}
            onArquivo={f => { if (f) void acoes.enviarFoto(f, tipoFoto) }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 8 }}>
          {midia.fotos.map(f => (
            <div key={f.id} style={{ position: 'relative' }}>
              <img src={f.dataUrl} alt={`Foto ${f.tipo}`} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '50%', border: '4px solid #111', display: 'block' }} />
              <div style={{ fontSize: 11, textAlign: 'center', color: f.tipo === 'chefe' ? '#ffd88a' : COR.apagado }}>{f.tipo === 'chefe' ? 'Chefe' : 'Comum'}</div>
              <button type="button" aria-label="Apagar foto" disabled={ocupado}
                onClick={() => { if (confirmarApagar(f.id, 'Foto')) void acoes.apagarFoto(f) }}
                style={{ ...botao, position: 'absolute', top: 0, right: 0, padding: 6, borderRadius: 8 }}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        {midia.fotos.length === 0 && <div style={{ fontSize: 13, color: COR.apagado }}>Sem fotos. O jogo usa os bichos originais.</div>}
      </section>

      <section style={cartao}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Áudios ({midia.audios.length})</h2>
        <div style={{ fontSize: 13, color: COR.apagado }}>Máximo de {AUDIO_MAX_SEGUNDOS} s por áudio. Curto pesa menos.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ArquivoBotao rotulo="Enviar áudio" icone={<Upload size={18} />} accept="audio/*" desativado={ocupado || grav.gravando}
            onArquivo={f => { if (f) void acoes.guardarAudio(f, f.name.replace(/\.[^.]+$/, '')) }} />
          <button type="button" style={{ ...botao, borderColor: grav.gravando ? COR.erro : COR.linha }} disabled={ocupado} onClick={() => void grav.alternar()}>
            {grav.gravando ? <><Square size={18} /> Parar ({grav.segundos}/{AUDIO_MAX_SEGUNDOS} s)</> : <><Mic size={18} /> Gravar</>}
          </button>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          {midia.audios.map(a => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, borderTop: `1px solid ${COR.linha}`, paddingTop: 6 }}>
              <button type="button" aria-label={`Tocar ${a.nome}`} style={{ ...botao, padding: 8 }} onClick={() => tocar(a.dataUrl, () => avisar('Não deu para tocar.', true))}><Play size={16} /></button>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</span>
              <span style={{ fontSize: 12, color: COR.apagado }}>{a.segundos.toLocaleString('pt-BR')} s</span>
              <button type="button" aria-label={`Apagar ${a.nome}`} disabled={ocupado} style={{ ...botao, padding: 8 }}
                onClick={() => { if (confirmarApagar(a.id, 'Áudio')) void acoes.apagarAudio(a) }}>
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        {midia.audios.length === 0 && <div style={{ fontSize: 13, color: COR.apagado }}>Sem áudios. Os inimigos ficam calados.</div>}
      </section>
    </>
  )
}
