import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { firebaseConfigurado } from '../firebase'
import { obterAuth } from '../firebaseAuth'
import * as repo from '../midia/repositorio'
import * as repoMonstros from '../midia/monstros'
import * as repoEfeitos from '../midia/efeitos'
import { monstrosQueUsam, semMidia, type ConfigMonstro, type ConfigsMonstros } from '../midia/monstros'
import { blobParaDataUrl, comprimirFoto, duracaoAudio } from '../midia/captura'
import { erroAudio, erroFoto } from '../midia/limites'
import { MIDIA_VAZIA, type Midia, type TipoFoto } from '../midia/tipos'
import type { TipoInimigo } from '../jogo/cacadaLogica'
import { midiaDemo, modoDemo, monstrosDemo } from '../demo'
import { OWNER_EMAIL } from './dono'
import ConfigBiblioteca from './ConfigBiblioteca'
import ConfigMonstros from './ConfigMonstros'
import ConfigRanking from './ConfigRanking'
import { rankingAdmin } from '../ranking/fonte'
import { COR, botao, cartao, type Acoes } from './ui'

type Aba = 'monstros' | 'biblioteca' | 'ranking'

/** Chamado quando a mídia muda: o jogo recarrega na volta. */
export default function ConfigTela({ onVoltar }: { onVoltar: (mudou: boolean) => void }) {
  const [usuario, setUsuario] = useState<User | null | undefined>(firebaseConfigurado && !modoDemo ? undefined : null)
  const [midia, setMidia] = useState<Midia>(() => (modoDemo ? midiaDemo() : MIDIA_VAZIA))
  const [monstros, setMonstros] = useState<ConfigsMonstros>(() => (modoDemo ? monstrosDemo() : {}))
  const [efeitos, setEfeitos] = useState<repoEfeitos.ConfigEfeitos>(repoEfeitos.EFEITOS_PADRAO)
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [aba, setAba] = useState<Aba>('monstros')
  const mudouRef = useRef(false)

  useEffect(() => {
    if (!firebaseConfigurado || modoDemo) return
    // Login anônimo é só do ranking: aqui conta como sem login.
    return onAuthStateChanged(obterAuth(), u => setUsuario(u && !u.isAnonymous ? u : null))
  }, [])

  // Demo (só em dev) pula o login e guarda tudo em memória.
  const ehDono = modoDemo || (!!usuario && usuario.email === OWNER_EMAIL && usuario.emailVerified)

  useEffect(() => {
    if (!ehDono || modoDemo) return
    void Promise.all([repo.carregarMidia(true), repoMonstros.carregarMonstros(true), repoEfeitos.carregarEfeitos(true)])
      .then(([m, c, f]) => { setMidia(m); setMonstros(c); setEfeitos(f) })
  }, [ehDono])

  const avisar = (texto: string, erro = false) => setAviso({ texto, erro })

  const recarregar = async () => {
    mudouRef.current = true
    if (modoDemo) return
    const [m, c, f] = await Promise.all([repo.carregarMidia(true), repoMonstros.carregarMonstros(true), repoEfeitos.carregarEfeitos(true)])
    setMidia(m)
    setMonstros(c)
    setEfeitos(f)
  }

  async function tarefa<T>(fn: () => Promise<T>): Promise<T | null> {
    setOcupado(true)
    try { return await fn() } catch (err) {
      console.error(err)
      avisar('Não deu certo. Tente de novo.', true)
      return null
    } finally { setOcupado(false) }
  }

  const gravarMonstro = async (tipo: TipoInimigo, cfg: ConfigMonstro | null) => {
    if (modoDemo) {
      setMonstros(m => { const n = { ...m }; if (cfg) n[tipo] = cfg; else delete n[tipo]; return n })
      return
    }
    if (cfg) await repoMonstros.salvarMonstro(tipo, cfg)
    else await repoMonstros.limparMonstro(tipo)
  }

  /** Antes de apagar mídia em uso, tira a referência de quem usa. */
  const soltarReferencias = async (midiaId: string) => {
    if (efeitos.arrancaOlho === midiaId) {
      if (modoDemo) setEfeitos({ arrancaOlho: null })
      else await repoEfeitos.salvarSomArrancaOlho(null)
    }
    for (const t of monstrosQueUsam(midiaId, monstros)) await gravarMonstro(t, semMidia(monstros[t]!, midiaId))
  }

  const novoIdDemo = () => `demo-${Date.now()}`

  const acoes: Acoes = {
    midia, monstros, ocupado, avisar, efeitos,
    salvarSomArrancaOlho: async somId => {
      await tarefa(async () => {
        if (modoDemo) setEfeitos({ arrancaOlho: somId })
        else await repoEfeitos.salvarSomArrancaOlho(somId)
        await recarregar()
        avisar(somId ? 'Som do arranca-olho salvo.' : 'Arranca-olho voltou ao som padrão.')
      })
    },
    enviarFoto: (arquivo: File, tipo: TipoFoto) => tarefa(async () => {
      const dataUrl = await comprimirFoto(arquivo)
      const erro = erroFoto(dataUrl)
      if (erro) { avisar(erro, true); return null }
      let id: string
      if (modoDemo) {
        id = novoIdDemo()
        setMidia(m => ({ ...m, fotos: [...m.fotos, { id, dataUrl, tipo }] }))
      } else id = await repo.salvarFoto(dataUrl, tipo)
      await recarregar()
      avisar('Foto salva.')
      return id
    }),
    guardarAudio: (blob: Blob, nome: string) => tarefa(async () => {
      const segundos = await duracaoAudio(blob)
      const dataUrl = await blobParaDataUrl(blob)
      const erro = erroAudio(dataUrl, segundos)
      if (erro) { avisar(erro, true); return null }
      const s = Math.round(segundos * 10) / 10
      let id: string
      if (modoDemo) {
        id = novoIdDemo()
        setMidia(m => ({ ...m, audios: [...m.audios, { id, dataUrl, nome: nome.slice(0, 60), segundos: s }] }))
      } else id = await repo.salvarAudio(dataUrl, nome.slice(0, 60), s)
      await recarregar()
      avisar('Áudio salvo.')
      return id
    }),
    apagarFoto: async f => {
      await tarefa(async () => {
        await soltarReferencias(f.id)
        if (modoDemo) setMidia(m => ({ ...m, fotos: m.fotos.filter(x => x.id !== f.id) }))
        else await repo.apagarFoto(f.id)
        await recarregar()
      })
    },
    apagarAudio: async a => {
      await tarefa(async () => {
        await soltarReferencias(a.id)
        if (modoDemo) setMidia(m => ({ ...m, audios: m.audios.filter(x => x.id !== a.id) }))
        else await repo.apagarAudio(a.id)
        await recarregar()
      })
    },
    salvarMonstro: async (tipo, cfg) => {
      await tarefa(async () => {
        await gravarMonstro(tipo, cfg)
        await recarregar()
        avisar('Monstro salvo.')
      })
    },
    limparMonstro: async tipo => {
      await tarefa(async () => {
        await gravarMonstro(tipo, null)
        await recarregar()
        avisar('Monstro voltou ao padrão.')
      })
    },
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

  return (
    <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: COR.fundo, color: COR.texto, fontFamily: '"Inter", system-ui, sans-serif' }}>
      <div style={{ maxWidth: 600, margin: '0 auto', padding: 16, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" aria-label="Voltar ao jogo" style={botao} onClick={() => onVoltar(mudouRef.current)}>
            <ArrowLeft size={18} /> Jogo
          </button>
          <h1 style={{ margin: 0, fontSize: 18 }}>Configuração</h1>
          {modoDemo && <span style={{ marginLeft: 'auto', fontSize: 12, color: '#ffd88a' }}>Demo</span>}
        </header>

        {aviso && (
          <div role="status" style={{ ...cartao, borderColor: aviso.erro ? COR.erro : COR.ok, color: aviso.erro ? COR.erro : COR.ok, fontSize: 14 }}>
            {aviso.texto}
          </div>
        )}

        {!firebaseConfigurado && !modoDemo ? (
          <div style={cartao}>Firebase sem configuração. Preencha o arquivo .env e gere o build de novo.</div>
        ) : usuario === undefined ? (
          <div style={cartao}>Carregando…</div>
        ) : !ehDono && !usuario ? (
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
            <div role="tablist" aria-label="Seções" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4, padding: 4, background: COR.cartao, border: `1px solid ${COR.linha}`, borderRadius: 12 }}>
              {([['monstros', 'Monstros'], ['biblioteca', 'Biblioteca'], ['ranking', 'Ranking']] as const).map(([id, rotulo]) => (
                <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}
                  style={{ ...botao, justifyContent: 'center', padding: '10px 6px', border: 'none', background: aba === id ? '#2a2a2a' : 'transparent', color: aba === id ? COR.texto : COR.apagado }}>
                  {rotulo}
                </button>
              ))}
            </div>

            {aba === 'monstros' && <ConfigMonstros acoes={acoes} />}
            {aba === 'biblioteca' && <ConfigBiblioteca acoes={acoes} />}
            {aba === 'ranking' && (rankingAdmin
              ? <ConfigRanking admin={rankingAdmin} avisar={avisar} />
              : <div style={cartao}>Ranking indisponível.</div>)}

            {usuario && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: COR.apagado }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{usuario.email}</span>
                <button type="button" style={botao} onClick={() => void signOut(obterAuth())}>Sair</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
