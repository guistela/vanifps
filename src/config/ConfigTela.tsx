import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, Camera, ImagePlus, Mic, Play, Square, Trash2, Upload } from 'lucide-react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { firebaseConfigurado, obterAuth } from '../firebase'
import { apagarAudio, apagarFoto, carregarMidia, salvarAudio, salvarFoto } from '../midia/repositorio'
import { blobParaDataUrl, comprimirFoto, duracaoAudio, gravarAudio, type Gravacao } from '../midia/captura'
import { AUDIO_MAX_SEGUNDOS, erroAudio, erroFoto } from '../midia/limites'
import { MIDIA_VAZIA, type Midia, type TipoFoto } from '../midia/tipos'
import { OWNER_EMAIL } from './dono'

const COR = { fundo: '#0a0a0a', cartao: '#141414', linha: '#2a2a2a', texto: '#fff', apagado: '#aaa', erro: '#ef4444', ok: '#22c55e', destaque: '#38bdf8' }

const botao: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 10,
  border: `1px solid ${COR.linha}`, background: COR.cartao, color: COR.texto, fontSize: 14, fontWeight: 700,
  cursor: 'pointer', fontFamily: 'inherit',
}
const cartao: CSSProperties = { background: COR.cartao, border: `1px solid ${COR.linha}`, borderRadius: 12, padding: 14, display: 'grid', gap: 12 }

/** Chamado quando a mídia muda: o jogo recarrega na volta. */
export default function ConfigTela({ onVoltar }: { onVoltar: (mudou: boolean) => void }) {
  const [usuario, setUsuario] = useState<User | null | undefined>(firebaseConfigurado ? undefined : null)
  const [midia, setMidia] = useState<Midia>(MIDIA_VAZIA)
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [tipoFoto, setTipoFoto] = useState<TipoFoto>('comum')
  const [gravando, setGravando] = useState<{ inicio: number } | null>(null)
  const [agora, setAgora] = useState(0)
  const gravacaoRef = useRef<Gravacao | null>(null)
  const mudouRef = useRef(false)

  useEffect(() => {
    if (!firebaseConfigurado) return
    return onAuthStateChanged(obterAuth(), setUsuario)
  }, [])

  const ehDono = !!usuario && usuario.email === OWNER_EMAIL && usuario.emailVerified

  useEffect(() => {
    if (!ehDono) return
    void carregarMidia(true).then(setMidia)
  }, [ehDono])

  useEffect(() => {
    if (!gravando) return
    const t = window.setInterval(() => setAgora(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [gravando])

  useEffect(() => () => gravacaoRef.current?.parar(), [])

  const avisar = (texto: string, erro = false) => setAviso({ texto, erro })

  const recarregar = async () => {
    mudouRef.current = true
    setMidia(await carregarMidia(true))
  }

  const tarefa = async (fn: () => Promise<void>) => {
    setOcupado(true)
    try { await fn() } catch (err) {
      console.error(err)
      avisar('Não deu certo. Tente de novo.', true)
    } finally { setOcupado(false) }
  }

  const entrar = async () => {
    const auth = obterAuth()
    const provedor = new GoogleAuthProvider()
    try {
      await signInWithPopup(auth, provedor)
    } catch (err) {
      const codigo = (err as { code?: string }).code ?? ''
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(codigo)) {
        await signInWithRedirect(auth, provedor)
      } else if (codigo !== 'auth/popup-closed-by-user' && codigo !== 'auth/cancelled-popup-request') {
        avisar('Falha no login.', true)
      }
    }
  }

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return
    void tarefa(async () => {
      const dataUrl = await comprimirFoto(arquivo)
      const erro = erroFoto(dataUrl)
      if (erro) { avisar(erro, true); return }
      await salvarFoto(dataUrl, tipoFoto)
      await recarregar()
      avisar('Foto salva.')
    })
  }

  const guardarAudio = (blob: Blob, nome: string) => {
    void tarefa(async () => {
      const segundos = await duracaoAudio(blob)
      const dataUrl = await blobParaDataUrl(blob)
      const erro = erroAudio(dataUrl, segundos)
      if (erro) { avisar(erro, true); return }
      await salvarAudio(dataUrl, nome.slice(0, 60), Math.round(segundos * 10) / 10)
      await recarregar()
      avisar('Áudio salvo.')
    })
  }

  const alternarGravacao = async () => {
    if (gravacaoRef.current) {
      gravacaoRef.current.parar()
      return
    }
    try {
      const inicio = Date.now()
      gravacaoRef.current = await gravarAudio(blob => {
        gravacaoRef.current = null
        setGravando(null)
        const hora = new Date(inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        guardarAudio(blob, `Gravação ${hora}`)
      }, msg => avisar(msg, true))
      setGravando({ inicio })
      setAgora(inicio)
    } catch {
      avisar('Sem acesso ao microfone.', true)
    }
  }

  const tocar = (dataUrl: string) => { void new Audio(dataUrl).play().catch(() => avisar('Não deu para tocar.', true)) }

  const segundosGravando = gravando ? Math.min(AUDIO_MAX_SEGUNDOS, Math.floor((agora - gravando.inicio) / 1000)) : 0

  return (
    <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: COR.fundo, color: COR.texto, fontFamily: '"Inter", system-ui, sans-serif' }}>
      <div style={{ maxWidth: 600, margin: '0 auto', padding: 16, display: 'grid', gap: 16 }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" aria-label="Voltar ao jogo" style={botao} onClick={() => onVoltar(mudouRef.current)}>
            <ArrowLeft size={18} /> Jogo
          </button>
          <h1 style={{ margin: 0, fontSize: 18 }}>Configuração</h1>
        </header>

        {aviso && (
          <div role="status" style={{ ...cartao, borderColor: aviso.erro ? COR.erro : COR.ok, color: aviso.erro ? COR.erro : COR.ok, fontSize: 14 }}>
            {aviso.texto}
          </div>
        )}

        {!firebaseConfigurado ? (
          <div style={cartao}>Firebase sem configuração. Preencha o arquivo .env e gere o build de novo.</div>
        ) : usuario === undefined ? (
          <div style={cartao}>Carregando…</div>
        ) : !usuario ? (
          <div style={cartao}>
            <div style={{ fontSize: 14, color: COR.apagado }}>Só o dono configura fotos e áudios.</div>
            <button type="button" style={botao} onClick={() => void entrar()}>Entrar com Google</button>
          </div>
        ) : !ehDono ? (
          <div style={cartao}>
            <div style={{ fontSize: 14 }}>Esta conta não pode configurar.</div>
            <button type="button" style={botao} onClick={() => void signOut(obterAuth())}>Sair</button>
          </div>
        ) : (
          <>
            <section style={cartao}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Fotos dos inimigos ({midia.fotos.length})</h2>
              <div style={{ display: 'flex', gap: 8 }} role="radiogroup" aria-label="Tipo da foto">
                {(['comum', 'chefe'] as const).map(t => (
                  <button key={t} type="button" role="radio" aria-checked={tipoFoto === t} onClick={() => setTipoFoto(t)}
                    style={{ ...botao, flex: 1, justifyContent: 'center', borderColor: tipoFoto === t ? COR.destaque : COR.linha }}>
                    {t === 'comum' ? 'Comum' : 'Chefe'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <ArquivoBotao rotulo="Galeria" icone={<ImagePlus size={18} />} accept="image/*" desativado={ocupado} onArquivo={escolherFoto} />
                <ArquivoBotao rotulo="Câmera" icone={<Camera size={18} />} accept="image/*" capture desativado={ocupado} onArquivo={escolherFoto} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 8 }}>
                {midia.fotos.map(f => (
                  <div key={f.id} style={{ position: 'relative' }}>
                    <img src={f.dataUrl} alt={`Foto ${f.tipo}`} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '50%', border: '4px solid #111', display: 'block' }} />
                    <div style={{ fontSize: 11, textAlign: 'center', color: f.tipo === 'chefe' ? '#ffd88a' : COR.apagado }}>{f.tipo === 'chefe' ? 'Chefe' : 'Comum'}</div>
                    <button type="button" aria-label="Apagar foto" disabled={ocupado}
                      onClick={() => { if (confirm('Apagar esta foto?')) void tarefa(async () => { await apagarFoto(f.id); await recarregar() }) }}
                      style={{ ...botao, position: 'absolute', top: 0, right: 0, padding: 6, borderRadius: 8 }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              {midia.fotos.length === 0 && <div style={{ fontSize: 13, color: COR.apagado }}>Sem fotos. O jogo usa os bichos originais.</div>}
            </section>

            <section style={cartao}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Falas dos inimigos ({midia.audios.length})</h2>
              <div style={{ fontSize: 13, color: COR.apagado }}>Máximo de {AUDIO_MAX_SEGUNDOS} s por áudio. Curto pesa menos.</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <ArquivoBotao rotulo="Enviar áudio" icone={<Upload size={18} />} accept="audio/*" desativado={ocupado || !!gravando}
                  onArquivo={f => { if (f) guardarAudio(f, f.name.replace(/\.[^.]+$/, '')) }} />
                <button type="button" style={{ ...botao, borderColor: gravando ? COR.erro : COR.linha }} disabled={ocupado} onClick={() => void alternarGravacao()}>
                  {gravando ? <><Square size={18} /> Parar ({segundosGravando}/{AUDIO_MAX_SEGUNDOS} s)</> : <><Mic size={18} /> Gravar</>}
                </button>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {midia.audios.map(a => (
                  <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, borderTop: `1px solid ${COR.linha}`, paddingTop: 6 }}>
                    <button type="button" aria-label={`Tocar ${a.nome}`} style={{ ...botao, padding: 8 }} onClick={() => tocar(a.dataUrl)}><Play size={16} /></button>
                    <span style={{ flex: 1, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</span>
                    <span style={{ fontSize: 12, color: COR.apagado }}>{a.segundos.toLocaleString('pt-BR')} s</span>
                    <button type="button" aria-label={`Apagar ${a.nome}`} disabled={ocupado} style={{ ...botao, padding: 8 }}
                      onClick={() => { if (confirm('Apagar este áudio?')) void tarefa(async () => { await apagarAudio(a.id); await recarregar() }) }}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              {midia.audios.length === 0 && <div style={{ fontSize: 13, color: COR.apagado }}>Sem áudios. Os inimigos ficam calados.</div>}
            </section>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: COR.apagado }}>
              <span style={{ flex: 1 }}>{usuario.email}</span>
              <button type="button" style={botao} onClick={() => void signOut(obterAuth())}>Sair</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ArquivoBotao({ rotulo, icone, accept, capture, desativado, onArquivo }: {
  rotulo: string; icone: ReactNode; accept: string; capture?: boolean; desativado: boolean
  onArquivo: (f: File | undefined) => void
}) {
  return (
    <label style={{ ...botao, opacity: desativado ? 0.5 : 1, pointerEvents: desativado ? 'none' : 'auto' }}>
      {icone} {rotulo}
      <input
        type="file" accept={accept} {...(capture ? { capture: 'environment' as const } : {})}
        style={{ display: 'none' }} disabled={desativado}
        onChange={ev => { onArquivo(ev.target.files?.[0]); ev.target.value = '' }}
      />
    </label>
  )
}
