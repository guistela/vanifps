import { useState, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronRight, Eye, ImageOff, ImagePlus, Mic, Play, Skull, Square, Upload, Volume2 } from 'lucide-react'
import { TIPOS_ATIRADORES, ehChefe, type TipoInimigo } from '../jogo/cacadaLogica'
import { AUDIO_MAX_SEGUNDOS } from '../midia/limites'
import { CONFIG_VAZIA, type ConfigMonstro } from '../midia/monstros'
import { ArquivoBotao, COR, TIPOS_CONFIG, botao, cartao, nomeMonstro, tocar, useGravacao, type Acoes } from './ui'

const MINI = 48

/** Um monstro por linha. Tocar abre o editor dele. */
export default function ConfigMonstros({ acoes }: { acoes: Acoes }) {
  const [editando, setEditando] = useState<TipoInimigo | null>(null)
  if (editando) return <EditorMonstro key={editando} tipo={editando} acoes={acoes} onFechar={() => setEditando(null)} />

  const { midia, monstros } = acoes
  return (
    <>
    <SomArrancaOlho acoes={acoes} />
    <section style={{ ...cartao, gap: 0, padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: 14, fontSize: 13, color: COR.apagado, borderBottom: `1px solid ${COR.linha}` }}>
        Escolha um monstro para dar foto e sons próprios. Sem nada, ele usa o padrão.
      </div>
      {TIPOS_CONFIG.map(t => {
        const cfg = monstros[t]
        const foto = cfg?.fotoId ? midia.fotos.find(f => f.id === cfg.fotoId) : undefined
        const temVivo = !!cfg?.somVivoId && midia.audios.some(a => a.id === cfg.somVivoId)
        const temMorte = !!cfg?.somMorteId && midia.audios.some(a => a.id === cfg.somMorteId)
        return (
          <button key={t} type="button" onClick={() => setEditando(t)} aria-label={`Configurar ${nomeMonstro(t)}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '10px 14px', background: 'transparent',
              border: 'none', borderBottom: `1px solid ${COR.linha}`, color: COR.texto, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
            }}>
            <Miniatura dataUrl={foto?.dataUrl} chefe={ehChefe(t)} />
            <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: ehChefe(t) ? '#ffd88a' : COR.texto }}>{nomeMonstro(t)}</span>
              <span style={{ fontSize: 12, color: COR.apagado }}>{cfg ? 'Configurado' : 'Padrão'}</span>
            </span>
            <span style={{ display: 'flex', gap: 6, color: COR.destaque }}>
              {temVivo && <span title={`Som enquanto vivo, a cada ${cfg!.intervaloSeg} s`} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 11 }}><Volume2 size={16} />{cfg!.intervaloSeg}s</span>}
              {temMorte && <span title="Som ao morrer"><Skull size={16} /></span>}
            </span>
            <ChevronRight size={18} color={COR.apagado} />
          </button>
        )
      })}
    </section>
    </>
  )
}

/** Efeito do poder: o dono troca o som sintetizado por um da biblioteca. Salva na hora. */
function SomArrancaOlho({ acoes }: { acoes: Acoes }) {
  const atual = acoes.efeitos.arrancaOlho
  return (
    <section style={cartao}>
      <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}><Eye size={18} /> Som do arranca-olho</h3>
      <div style={{ fontSize: 13, color: COR.apagado }}>{atual ? 'Usando um som da biblioteca.' : 'Usando o som padrão.'} Toca mesmo com as falas dos monstros desligadas.</div>
      <SeletorSom valor={atual} onMudar={id => void acoes.salvarSomArrancaOlho(id)} acoes={acoes} rotulo="Som do arranca-olho" />
      <button type="button" disabled={acoes.ocupado || !atual} onClick={() => void acoes.salvarSomArrancaOlho(null)}
        style={{ ...botao, justifySelf: 'start', opacity: atual ? 1 : 0.5 }}>
        Limpar (volta ao som padrão)
      </button>
    </section>
  )
}

function Miniatura({ dataUrl, chefe }: { dataUrl?: string; chefe: boolean }) {
  const borda = `3px solid ${chefe ? '#5a4520' : '#111'}`
  if (dataUrl) return <img src={dataUrl} alt="" style={{ width: MINI, height: MINI, borderRadius: '50%', objectFit: 'cover', border: borda, flexShrink: 0 }} />
  return (
    <span style={{ width: MINI, height: MINI, borderRadius: '50%', border: borda, background: '#1f1f1f', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      <ImageOff size={18} color="#555" />
    </span>
  )
}

function EditorMonstro({ tipo, acoes, onFechar }: { tipo: TipoInimigo; acoes: Acoes; onFechar: () => void }) {
  const { midia, ocupado } = acoes
  const original = acoes.monstros[tipo]
  const [cfg, setCfg] = useState<ConfigMonstro>(() => original ?? CONFIG_VAZIA)
  const mudar = (p: Partial<ConfigMonstro>) => setCfg(c => ({ ...c, ...p }))

  const salvar = async () => {
    await acoes.salvarMonstro(tipo, cfg)
    onFechar()
  }
  const limpar = async () => {
    if (!confirm(`${nomeMonstro(tipo)} volta ao padrão. Continuar?`)) return
    await acoes.limparMonstro(tipo)
    onFechar()
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" style={botao} onClick={onFechar} aria-label="Voltar à lista"><ArrowLeft size={18} /></button>
        <h2 style={{ margin: 0, fontSize: 17, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nomeMonstro(tipo)}</h2>
      </div>

      <section style={cartao}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Foto</h3>
        <div style={{ fontSize: 13, color: COR.apagado }}>Vale para todo monstro deste tipo, sempre a mesma.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: 8 }} role="radiogroup" aria-label="Foto do monstro">
          <Opcao marcada={cfg.fotoId === null} onClick={() => mudar({ fotoId: null })} rotulo="Sorteio">
            <span style={{ width: '100%', aspectRatio: '1', borderRadius: '50%', background: '#1f1f1f', display: 'grid', placeItems: 'center', fontSize: 11, color: COR.apagado }}>Padrão</span>
          </Opcao>
          {midia.fotos.map(f => (
            <Opcao key={f.id} marcada={cfg.fotoId === f.id} onClick={() => mudar({ fotoId: f.id })} rotulo={`Foto ${f.tipo}`}>
              <img src={f.dataUrl} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '50%', display: 'block' }} />
            </Opcao>
          ))}
        </div>
        <ArquivoBotao rotulo="Enviar nova" icone={<ImagePlus size={18} />} accept="image/*" desativado={ocupado} estilo={{ justifySelf: 'start' }}
          onArquivo={f => {
            if (!f) return
            void acoes.enviarFoto(f, ehChefe(tipo) ? 'chefe' : 'comum').then(id => { if (id) mudar({ fotoId: id }) })
          }} />
      </section>

      {TIPOS_ATIRADORES.includes(tipo) && <ImagemProjetil cfg={cfg} mudar={mudar} acoes={acoes} tipo={tipo} />}

      <section style={cartao}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Som enquanto vivo</h3>
        <div style={{ fontSize: 13, color: COR.apagado }}>Repete enquanto ele está vivo e perto de você.</div>
        <SeletorSom valor={cfg.somVivoId} onMudar={id => mudar({ somVivoId: id })} acoes={acoes} rotulo="Som enquanto vivo" />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }} role="radiogroup" aria-label="Intervalo">
          <span style={{ fontSize: 13, color: COR.apagado }}>Repetir a cada</span>
          {([2, 3] as const).map(s => (
            <button key={s} type="button" role="radio" aria-checked={cfg.intervaloSeg === s} onClick={() => mudar({ intervaloSeg: s })}
              style={{ ...botao, padding: '8px 14px', borderColor: cfg.intervaloSeg === s ? COR.destaque : COR.linha }}>{s} s</button>
          ))}
        </div>
      </section>

      <section style={cartao}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Som ao morrer</h3>
        <div style={{ fontSize: 13, color: COR.apagado }}>Toca uma vez quando você abate.</div>
        <SeletorSom valor={cfg.somMorteId} onMudar={id => mudar({ somMorteId: id })} acoes={acoes} rotulo="Som ao morrer" />
      </section>

      {cfg.fotoId === null && cfg.somVivoId === null && cfg.somMorteId === null && !cfg.projetilFotoId && (
        <div style={{ fontSize: 13, color: COR.apagado }}>Sem foto e sem sons, salvar só tira as falas soltas deste monstro. Para voltar ao padrão, use Limpar.</div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button type="button" disabled={ocupado} onClick={() => void limpar()} style={{ ...botao, justifyContent: 'center', opacity: original ? 1 : 0.5 }}>
          Limpar (volta ao padrão)
        </button>
        <button type="button" disabled={ocupado} onClick={() => void salvar()} style={{ ...botao, justifyContent: 'center', borderColor: COR.ok, color: COR.ok }}>
          <Check size={18} /> Salvar
        </button>
      </div>
      {!midia.audios.length && <div style={{ fontSize: 12, color: COR.apagado }}>A biblioteca ainda não tem áudios. Grave ou envie aqui mesmo.</div>}
    </>
  )
}

/** Só para quem atira: o ovo vira a foto escolhida, girando no ar. */
function ImagemProjetil({ cfg, mudar, acoes, tipo }: {
  cfg: ConfigMonstro; mudar: (p: Partial<ConfigMonstro>) => void; acoes: Acoes; tipo: TipoInimigo
}) {
  const { midia, ocupado } = acoes
  const atual = cfg.projetilFotoId ? midia.fotos.find(f => f.id === cfg.projetilFotoId) : undefined
  return (
    <section style={cartao}>
      <h3 style={{ margin: 0, fontSize: 15 }}>Imagem do projétil</h3>
      <div style={{ fontSize: 13, color: COR.apagado }}>O que ele atira vira esta foto, girando. Sem foto, atira o ovo padrão.</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Miniatura dataUrl={atual?.dataUrl} chefe={ehChefe(tipo)} />
        <span style={{ fontSize: 13, color: COR.apagado }}>{atual ? 'Usando a foto escolhida.' : 'Usando o ovo padrão.'}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: 8 }} role="radiogroup" aria-label="Imagem do projétil">
        {midia.fotos.map(f => (
          <Opcao key={f.id} marcada={cfg.projetilFotoId === f.id} onClick={() => mudar({ projetilFotoId: f.id })} rotulo={`Projétil foto ${f.tipo}`}>
            <img src={f.dataUrl} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '50%', display: 'block' }} />
          </Opcao>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <ArquivoBotao rotulo="Enviar nova" icone={<ImagePlus size={18} />} accept="image/*" desativado={ocupado}
          onArquivo={f => {
            if (!f) return
            void acoes.enviarFoto(f, ehChefe(tipo) ? 'chefe' : 'comum').then(id => { if (id) mudar({ projetilFotoId: id }) })
          }} />
        <button type="button" disabled={ocupado || !cfg.projetilFotoId} onClick={() => mudar({ projetilFotoId: null })}
          style={{ ...botao, opacity: cfg.projetilFotoId ? 1 : 0.5 }}>
          Limpar (volta ao ovo)
        </button>
      </div>
    </section>
  )
}

function Opcao({ marcada, onClick, rotulo, children }: { marcada: boolean; onClick: () => void; rotulo: string; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={marcada} aria-label={rotulo} onClick={onClick}
      style={{ padding: 3, borderRadius: '50%', border: `3px solid ${marcada ? COR.destaque : 'transparent'}`, background: 'transparent', cursor: 'pointer' }}>
      {children}
    </button>
  )
}

function SeletorSom({ valor, onMudar, acoes, rotulo }: {
  valor: string | null; onMudar: (id: string | null) => void; acoes: Acoes; rotulo: string
}) {
  const { midia, ocupado, avisar } = acoes
  const guardar = (blob: Blob, nome: string) => void acoes.guardarAudio(blob, nome).then(id => { if (id) onMudar(id) })
  const grav = useGravacao(guardar, msg => avisar(msg, true))
  const atual = valor ? midia.audios.find(a => a.id === valor) : undefined
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <select value={atual ? atual.id : ''} aria-label={rotulo} onChange={ev => onMudar(ev.target.value || null)}
          style={{ ...botao, flex: 1, minWidth: 0, fontWeight: 400, appearance: 'auto' }}>
          <option value="">Nenhum</option>
          {midia.audios.map(a => <option key={a.id} value={a.id}>{a.nome} ({a.segundos.toLocaleString('pt-BR')} s)</option>)}
        </select>
        <button type="button" aria-label={`Ouvir ${rotulo.toLowerCase()}`} disabled={!atual} style={{ ...botao, padding: '8px 12px', opacity: atual ? 1 : 0.5 }}
          onClick={() => { if (atual) tocar(atual.dataUrl, () => avisar('Não deu para tocar.', true)) }}>
          <Play size={16} /> Ouvir
        </button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={{ ...botao, padding: '8px 12px', borderColor: grav.gravando ? COR.erro : COR.linha }} disabled={ocupado} onClick={() => void grav.alternar()}>
          {grav.gravando ? <><Square size={16} /> Parar ({grav.segundos}/{AUDIO_MAX_SEGUNDOS} s)</> : <><Mic size={16} /> Gravar novo</>}
        </button>
        <ArquivoBotao rotulo="Enviar novo" icone={<Upload size={16} />} accept="audio/*" desativado={ocupado || grav.gravando} estilo={{ padding: '8px 12px' }}
          onArquivo={f => { if (f) guardar(f, f.name.replace(/\.[^.]+$/, '')) }} />
      </div>
    </div>
  )
}
