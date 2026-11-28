import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Maximize, Pause, Play, RotateCw, Settings } from 'lucide-react'
import { createSfx, type ArcadeSfx } from './arcadeSfx'
import { desenharInimigo, projetarCabeca } from './cacadaModelo'
import { ARMAS, ORDEM_ARMAS, cheia, coletar, criarArsenal, gastar, podeUsar, proximaArma, trocar, type Arma, type Arsenal } from './cacadaArsenal'
import { desenharArmaNaMao } from './cacadaArmasVisual'
import { olharComMouse } from './cacadaMouse'
import { emojiSprite } from './arcadeSprites'
import { desenharFotoNaCabeca, prepararFotos } from './fotoSprite'
import { fotoDoInimigo } from './fotosInimigo'
import { quemFala } from './falas'
import { criarVozes } from './vozes'
import { DIST_SOM_VIVO, escolherSonsVivos, midiaDoMonstro, somDeMonstroLiberado, somVivoDevido, type MidiaMonstro } from './somMonstro'
import { SalvarNoRanking } from '../ranking/RankingUI'
import { modoDemo } from '../demo'
import type { FotoMidia, Midia } from '../midia/tipos'
import type { ConfigsMonstros } from '../midia/monstros'
import {
  DIFICULDADES, INICIO, comBonusCelular, BONUS_CELULAR,
  STATS_INIMIGO, andar, atirar, avancarProjeteis, bonusOnda, devoSoltarDrop, difAngulo, DROPS_CHAO, ehChefe, faseDaOnda, inclinar, intensidadeAcerto, lancarRaio, posicaoDoDrop, montarOnda, moverInimigos, PISCAR_ACERTO_MS, pontosAbate, rotasAte, sortearDropNoChao,
  type Andar, type Projetil,
  type Inimigo, type Jogador, type NivelDificuldade, type TipoInimigo,
} from './cacadaLogica'

/** Som de quem está vivo: no máximo 2 juntos. Som de morte: no máximo 3 sobrepostos. */
const MAX_SONS_VIVOS = 2
const MAX_SONS_MORTE = 3
const ALCANCE_SOM_MORTE = 12

const MG = {
  page: '#0a0a0a',
  surface: '#141414',
  card: '#1c1c1c',
  ink: '#ffffff',
  muted: '#aaaaaa',
  line: '#2a2a2a',
  lineStrong: '#3a3a3a',
  accent: '#38bdf8',
} as const

// Raycasting em canvas 2D (estilo FPS dos anos 90): 3D sem WebGL nem biblioteca.
// Resolução interna baixa e esticada com pixelated — leve até em celular fraco.
const RW = 320
const RH = 240
const FOV = Math.PI / 3
const TAN_MEIO_FOV = Math.tan(FOV / 2)
const VEL_JOGADOR = 2.6
const VEL_GIRO = 2.4
const VEL_INCLINAR = 1.2
/** Toque mais curto e mais parado que isso é tiro, não mira. */
const TAP_PX = 14
const TAP_MS = 260
const RAJADA_TAP_MS = 320
type Drop = Exclude<Arma, 'soco'> | 'cura'
const CHANCE_COXINHA = 0.2
const CURA_COXINHA = 25
const PAUSA_ENTRE_ONDAS_MS = 1600
const CHAVE_DIFICULDADE = 'vanifps:dificuldade'
const CHAVE_VOLUME = 'vanifps:volumeMusica'
const CHAVE_VOLUME_VOZES = 'vanifps:volumeVozes'
const CHAVE_RECORDE = 'vanifps:recorde'
const CHAVE_FALAS = 'vanifps:falasMonstros'

const ITEM_EMOJI: Record<Drop, string> = { cura: '🍗', pulso: '🔋', dispersor: '📦', metralhadora: '🧰' }
const COR_PAREDE: Record<number, [number, number, number]> = {
  1: [125, 125, 132],
  2: [150, 64, 52],
  3: [72, 112, 142],
}

// Letra grossa com sombra dura: leitura de FPS dos anos 90 sem pesar na tela pequena.
const HUD_TEXTO: CSSProperties = {
  fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', fontWeight: 800,
  letterSpacing: '0.04em', textShadow: '1px 1px 0 #000, -1px 0 0 #000',
}

type Etapa = 'menu' | 'jogando' | 'pausado' | 'fim'
/** `chao`: drop aleatório do mapa (conta no teto); sem ele, deixado por um bicho. */
interface Item { tipo: Drop; x: number; y: number; chao?: boolean }
interface Hud { score: number; vida: number; vidaMax: number; onda: number; andar: number; restam: number; arsenal: Arsenal }

interface Estado {
  jogador: Jogador
  inimigos: Inimigo[]
  itens: Item[]
  onda: number
  score: number
  proximoTiroEm: number
  danoAte: number
  proximaDorEm: number
  distanciaPasso: number
  acertos: Map<number, number>
  proximaOndaEm: number
  aviso: string
  avisoAte: number
  semente: number
  arena: Andar
  projeteis: Projetil[]
  explosoes: { x: number; y: number; ate: number }[]
  arsenal: Arsenal
  /** Arma do último golpe: a animação termina com ela mesmo se a munição acabou. */
  ataque: Arma
  ataqueEm: number
  /** Drops aleatórios no chão: quando saiu o último e o sorteio do próximo intervalo. */
  ultimoDropEm: number
  sorteioDrop: number
  golpes: number
  tempo: number
  celulaJogador: number
  rotas: ReturnType<typeof rotasAte>
  /** Quem já falou nesta onda: cada bicho fala no máximo uma vez por onda. */
  falados: Set<number>
  ultimaFalaEm: number | null
  /** Último som "vivo" de cada inimigo (tempo de jogo). Zera na morte e na troca de onda. */
  ultimoSomVivo: Map<number, number>
}

interface Recorde { score: number; onda: number; andar: number; nivel: NivelDificuldade }

function lerRecorde(): Recorde | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_RECORDE) ?? 'null')
    if (v && typeof v === 'object' && typeof (v as Recorde).score === 'number') return v as Recorde
  } catch { /* storage bloqueado ou lixo: sem recorde */ }
  return null
}

/** Grava só se bater o recorde. Devolve o recorde vigente. */
function gravarRecorde(novo: Recorde): Recorde {
  const atual = lerRecorde()
  if (atual && atual.score >= novo.score) return atual
  try { localStorage.setItem(CHAVE_RECORDE, JSON.stringify(novo)) } catch { /* sem storage */ }
  return novo
}

function lerVolume(chave: string, padrao: number): number {
  try {
    const v = Number(localStorage.getItem(chave))
    if (localStorage.getItem(chave) !== null && Number.isFinite(v)) return Math.max(0, Math.min(1, v))
  } catch { /* storage bloqueado: usa o padrão */ }
  return padrao
}

function lerFalas(): boolean {
  try { return localStorage.getItem(CHAVE_FALAS) !== 'desligadas' } catch { return true }
}

function lerDificuldade(): NivelDificuldade {
  try {
    const v = localStorage.getItem(CHAVE_DIFICULDADE)
    if (v === 'facil' || v === 'normal' || v === 'dificil') return v
  } catch { /* storage bloqueado: usa o padrão */ }
  return 'normal'
}

function novoEstado(nivel: NivelDificuldade): Estado {
  const arena = faseDaOnda(1).arena
  const cfg = DIFICULDADES[nivel]
  const jogador: Jogador = { ...INICIO, vida: cfg.vidaJogador }
  const semente = Math.floor(Math.random() * 1e9)
  return {
    jogador,
    inimigos: montarOnda(1, cfg, jogador, semente, arena.mapa),
    itens: [{ x: 2.5, y: 1.5, tipo: armaAleatoria() }],
    onda: 1,
    score: 0,
    proximoTiroEm: 0,
    danoAte: 0,
    proximaDorEm: 0,
    distanciaPasso: 0,
    acertos: new Map(),
    proximaOndaEm: 0,
    aviso: `ANDAR 1 · ${faseDaOnda(1).arena.nome.toUpperCase()}`,
    avisoAte: 1500,
    semente,
    arena,
    projeteis: [],
    explosoes: [],
    arsenal: criarArsenal(),
    ataque: 'soco',
    ataqueEm: -1e9,
    ultimoDropEm: 0,
    sorteioDrop: Math.random(),
    golpes: 0,
    tempo: 0,
    celulaJogador: -1,
    rotas: new Map(),
    falados: new Set(),
    ultimaFalaEm: null,
    ultimoSomVivo: new Map(),
  }
}

function armaAleatoria(): Exclude<Arma, 'soco'> {
  const r = Math.random()
  return r < 0.5 ? 'pulso' : r < 0.8 ? 'dispersor' : 'metralhadora'
}

// Focal fixo: tela mais larga (celular deitado) abre o campo de visão para os
// lados sem achatar nem esticar a cena.
const FOCAL = RW / (2 * TAN_MEIO_FOV)
const RW_MAX = 640

interface Tela { rw: number; meioFov: number; angulos: Float32Array; correcoes: Float32Array; zbuf: Float32Array }

function criarTela(rw: number): Tela {
  const angulos = Float32Array.from({ length: rw }, (_, x) => Math.atan((x - rw / 2) / FOCAL))
  return { rw, meioFov: Math.atan(rw / 2 / FOCAL), angulos, correcoes: angulos.map(a => Math.cos(a)), zbuf: new Float32Array(rw) }
}

/** Largura interna que acompanha a proporção da tela, em pares para a mira cair no pixel do meio. */
function larguraParaTela(w: number, h: number): number {
  return Math.min(RW_MAX, Math.max(RW, Math.round((RH * w) / h / 2) * 2))
}

/** Fotos prontas para o quadro: só entram na escolha as que decodificaram. */
interface FotosProntas { sprites: Map<string, HTMLCanvasElement>; lista: FotoMidia[]; porTipo: Map<TipoInimigo, string> }

function desenhar(ctx: CanvasRenderingContext2D, e: Estado, agora: number, andando: boolean, t: Tela, fotos: FotosProntas) {
  const RW = t.rw
  const zbuf = t.zbuf
  const j = e.jogador
  const mapa = e.arena.mapa

  // Olhar para cima desce o horizonte (y-shear): a mira fica sempre no meio.
  const horiz = RH / 2 + (j.pitch ?? 0) * RH
  if (e.arena.ceu) {
    const ceu = ctx.createLinearGradient(0, horiz - RH, 0, horiz)
    ceu.addColorStop(0, '#16233f')
    ceu.addColorStop(1, e.arena.ceu)
    ctx.fillStyle = ceu
  } else ctx.fillStyle = e.arena.teto
  ctx.fillRect(0, 0, RW, Math.max(0, horiz))
  ctx.fillStyle = e.arena.piso
  ctx.fillRect(0, horiz, RW, RH - horiz)

  for (let x = 0; x < RW; x++) {
    const angRaio = j.ang + t.angulos[x]
    const r = lancarRaio(j.x, j.y, angRaio, mapa)
    const perp = Math.max(0.05, r.dist * t.correcoes[x])
    zbuf[x] = perp
    const h = RH / perp
    const base = COR_PAREDE[r.tipo] ?? COR_PAREDE[1]
    const posNaParede = r.lado === 0 ? j.y + r.dist * Math.sin(angRaio) : j.x + r.dist * Math.cos(angRaio)
    const frac = posNaParede - Math.floor(posNaParede)
    const junta = (frac * 4) % 1 < 0.06 ? 0.7 : 1
    const luz = Math.max(0.18, 1 - perp / 11) * (r.lado === 1 ? 0.72 : 1) * junta
    ctx.fillStyle = `rgb(${base[0] * luz | 0},${base[1] * luz | 0},${base[2] * luz | 0})`
    ctx.fillRect(x, horiz - h / 2, 1, h)
  }

  type Sprite = { x: number; y: number; emoji: string; escala: number; elevacao: number; flutua: boolean; brilho?: string }
  const sprites: Sprite[] = [
    // Item no chão grande e com brilho: some no piso escuro sem isso.
    ...e.itens.map(it => ({ x: it.x, y: it.y, emoji: ITEM_EMOJI[it.tipo], escala: 0.5, elevacao: 0, flutua: true, brilho: it.tipo === 'cura' ? '#ffb347' : '#5ff0ff' })),
    ...e.projeteis.map(p => ({ x: p.x, y: p.y, emoji: '🥚', escala: 0.18, elevacao: 0.42, flutua: false })),
    ...e.explosoes.filter(x => x.ate > agora).map(x => ({ x: x.x, y: x.y, emoji: '💥', escala: 1.2 * (0.6 + (x.ate - agora) / 700), elevacao: 0, flutua: false })),
  ]
  const objetos = [...e.inimigos, ...sprites]
    .map(obj => {
      const ang = difAngulo(Math.atan2(obj.y - j.y, obj.x - j.x), j.ang)
      const perp = Math.hypot(obj.x - j.x, obj.y - j.y) * Math.cos(ang)
      return { obj, ang, perp }
    })
    .filter(({ ang, perp }) => Math.abs(ang) < t.meioFov + 0.65 && perp > 0.15)
    .sort((a, b) => b.perp - a.perp)

  for (const { obj, ang, perp } of objetos) {
    if ('vida' in obj) {
      const atingido = intensidadeAcerto(e.acertos.get(obj.id), agora)
      const idFoto = fotos.porTipo.get(obj.tipo) ?? fotoDoInimigo(obj.id, obj.tipo, fotos.lista)
      const sprite = idFoto ? fotos.sprites.get(idFoto) : undefined
      desenharInimigo(ctx, obj, j, agora, RW, RH, FOCAL, zbuf, horiz, atingido)
      const cabeca = sprite ? projetarCabeca(obj, j, RW, RH, FOCAL, horiz, agora) : null
      if (cabeca && sprite) desenharFotoNaCabeca(ctx, cabeca, RW, zbuf, atingido, sprite)
      continue
    }
    const img = emojiSprite(obj.emoji, 32, obj.brilho)
    if (!img) continue
    const alturaParede = RH / perp
    const tam = alturaParede * obj.escala
    const cx = RW / 2 + Math.tan(ang) * FOCAL
    const topo = horiz + alturaParede / 2 - tam - obj.elevacao * alturaParede + (obj.flutua ? Math.sin(agora / 200 + obj.x) * Math.min(4, tam / 8) : 0)
    const x0 = Math.max(0, Math.floor(cx - tam / 2))
    const x1 = Math.min(RW - 1, Math.ceil(cx + tam / 2))
    // Desenha em faixas contínuas visíveis (atrás da parede fica cortado pelo z-buffer).
    let inicio = -1
    for (let x = x0; x <= x1 + 1; x++) {
      const visivel = x <= x1 && zbuf[x] > perp
      if (visivel && inicio < 0) inicio = x
      if (!visivel && inicio >= 0) {
        const sx = ((inicio - (cx - tam / 2)) / tam) * img.width
        const sw = ((x - inicio) / tam) * img.width
        ctx.drawImage(img, sx, 0, sw, img.height, inicio, topo, x - inicio, tam)
        inicio = -1
      }
    }
  }

  // Mira: contorno escuro (lê no céu claro) e traço claro (lê na parede escura).
  // Vermelha quando a arma na mão alcança um bicho na linha de tiro.
  const armaMira = ARMAS[e.arsenal.atual]
  const naLinha = atirar(j, e.inimigos, mapa, armaMira.alcance, armaMira.raio).acertou !== null
  const mx0 = RW / 2, my0 = RH / 2
  const tracos: [number, number, number, number][] = [
    [mx0 - 9, my0, mx0 - 3, my0], [mx0 + 3, my0, mx0 + 9, my0],
    [mx0, my0 - 9, mx0, my0 - 3], [mx0, my0 + 3, mx0, my0 + 9],
  ]
  ctx.lineCap = 'round'
  for (const [cor, larg] of [['rgba(0,0,0,0.85)', 4], [naLinha ? '#ff3b30' : '#ffffff', 2]] as const) {
    ctx.strokeStyle = cor
    ctx.lineWidth = larg
    ctx.beginPath()
    for (const [x1, y1, x2, y2] of tracos) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2) }
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(0,0,0,0.85)'
  ctx.beginPath(); ctx.arc(mx0, my0, 2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = naLinha ? '#ff3b30' : '#ffffff'
  ctx.beginPath(); ctx.arc(mx0, my0, 1, 0, Math.PI * 2); ctx.fill()
  ctx.lineCap = 'butt'

  const duracaoGolpe = e.ataque === 'soco' ? 260 : Math.min(ARMAS[e.ataque].intervalo, 180)
  const golpe = Math.min(1, (agora - e.ataqueEm) / duracaoGolpe)
  desenharArmaNaMao(ctx, golpe < 1 ? e.ataque : e.arsenal.atual, RW, RH, {
    golpe, maoDireita: e.golpes % 2 === 1, balanco: andando ? Math.sin(agora / 110) * 3 : 0, agora,
  })

  // Minimapa
  const c = 3
  const mx = RW - mapa[0].length * c - 4
  const my = 4
  ctx.globalAlpha = 0.75
  for (let y = 0; y < mapa.length; y++) {
    for (let x = 0; x < mapa[0].length; x++) {
      ctx.fillStyle = mapa[y][x] ? '#777' : '#111'
      ctx.fillRect(mx + x * c, my + y * c, c, c)
    }
  }
  ctx.fillStyle = '#ef4444'
  for (const i of e.inimigos) ctx.fillRect(mx + i.x * c - 1, my + i.y * c - 1, 2, 2)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(mx + j.x * c - 1.5, my + j.y * c - 1.5, 3, 3)
  ctx.globalAlpha = 1

  if (e.danoAte > agora) {
    ctx.fillStyle = `rgba(239,68,68,${0.35 * (e.danoAte - agora) / 300})`
    ctx.fillRect(0, 0, RW, RH)
  }

  if (e.avisoAte > agora) {
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 22px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(e.aviso, RW / 2, RH / 2 - 30)
  }
}

/**
 * Vida no topo: barra larga com a cor do perigo e o número ao lado. O rastro branco
 * mostra a perda do último dano e encolhe atrás da barra. Abaixo de 30%, pisca.
 */
function BarraVida({ vida, max, largura }: { vida: number; max: number; largura: number }) {
  const pct = Math.max(0, Math.min(1, max ? vida / max : 0))
  const cor = pct > 0.6 ? '#34c759' : pct > 0.3 ? '#ffcc00' : '#ff3b30'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} role="meter" aria-label="Vida" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.ceil(vida)}>
      <span style={{ fontSize: 16, color: cor }}>✚</span>
      <div style={{
        position: 'relative', width: largura, height: 12, borderRadius: 6, background: 'rgba(0,0,0,0.7)',
        border: '2px solid rgba(0,0,0,0.9)', boxShadow: '0 0 0 1px rgba(255,255,255,0.25)', overflow: 'hidden',
        animation: pct <= 0.3 ? 'cacada-vida-pisca 0.9s ease-in-out infinite' : undefined,
      }}>
        <div style={{ position: 'absolute', inset: 0, width: `${pct * 100}%`, background: '#ffffff', transition: 'width 600ms ease-out 180ms' }} />
        <div style={{ position: 'absolute', inset: 0, width: `${pct * 100}%`, background: cor, transition: 'width 90ms linear' }} />
      </div>
      <span style={{ fontSize: 16, color: cor, minWidth: 34 }}>{Math.ceil(vida)}</span>
      <style>{'@keyframes cacada-vida-pisca { 0%, 100% { opacity: 1 } 50% { opacity: 0.45 } }'}</style>
    </div>
  )
}

export default function CacadaGame({ midia, monstros, onConfig, onInicio }: {
  midia: Midia
  monstros: ConfigsMonstros
  onConfig: () => void
  onInicio: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const estadoRef = useRef<Estado | null>(null)
  const etapaRef = useRef<Etapa>('menu')
  const entradaRef = useRef({ jx: 0, jy: 0, giro: 0, incl: 0, tiro: false, pulso: false, teclas: new Set<string>() })
  // Toque na direita: arrastar mira; toque curto e parado atira.
  const ponteiros = useRef<{ mover: number | null; mirar: number | null; x: number; y: number; inicioEm: number; arrasto: number }>({
    mover: null, mirar: null, x: 0, y: 0, inicioEm: 0, arrasto: 0,
  })
  const registradoRef = useRef(false)
  const finalizarRef = useRef<() => void>(() => {})
  const hudRef = useRef<Hud | null>(null)
  const [sfx] = useState<ArcadeSfx>(createSfx)
  const [vozes] = useState(criarVozes)
  const fotosRef = useRef<FotosProntas>({ sprites: new Map(), lista: [], porTipo: new Map() })
  const monstrosRef = useRef<Map<TipoInimigo, MidiaMonstro>>(new Map())
  // Contagem de sons soltos tocando agora. Fica fora do Estado: o onended chega depois de reiniciar.
  const sonsRef = useRef({ vivos: 0, mortes: 0 })
  useEffect(() => {
    const porMonstro = new Map<TipoInimigo, MidiaMonstro>()
    for (const t of Object.keys(STATS_INIMIGO) as TipoInimigo[]) porMonstro.set(t, midiaDoMonstro(t, monstros, midia))
    monstrosRef.current = porMonstro
    let ativo = true
    void prepararFotos(midia.fotos).then(sprites => {
      if (!ativo) return
      // Foto do tipo vale para todos daquele tipo, chefes inclusive.
      const porTipo = new Map<TipoInimigo, string>()
      for (const [t, m] of porMonstro) if (m.foto && sprites.has(m.foto.id)) porTipo.set(t, m.foto.id)
      fotosRef.current = { sprites, lista: midia.fotos.filter(f => sprites.has(f.id)), porTipo }
    })
    return () => { ativo = false }
  }, [midia, monstros])

  const [etapa, setEtapa] = useState<Etapa>('menu')
  const [nivel, setNivel] = useState<NivelDificuldade>(lerDificuldade)
  const [hud, setHud] = useState<Hud>({ score: 0, vida: 100, vidaMax: 100, onda: 1, andar: 1, restam: 0, arsenal: criarArsenal() })
  const [recorde, setRecorde] = useState<Recorde | null>(lerRecorde)
  const [novoRecorde, setNovoRecorde] = useState(false)
  const [partida, setPartida] = useState({ id: 0, pontos: 0, andar: 1, onda: 1 })
  // O knob anda por estilo direto: setState a cada pointermove re-renderiza o jogo e engasga o polegar.
  const knobRef = useRef<HTMLDivElement>(null)
  const [origemManche, setOrigemManche] = useState<{ x: number; y: number } | null>(null)

  // Celular deitado: jogo em tela cheia, controles por cima da cena.
  const [janela, setJanela] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const medir = () => setJanela({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', medir)
    window.addEventListener('orientationchange', medir)
    return () => {
      window.removeEventListener('resize', medir)
      window.removeEventListener('orientationchange', medir)
    }
  }, [])
  const toque = useMemo(() => window.matchMedia?.('(pointer: coarse)').matches ?? false, [])
  const [emTelaCheia, setEmTelaCheia] = useState(false)
  // PC em tela cheia usa o layout de tela inteira; o mouse trava o ponteiro em vez do manche.
  const deitado = (toque && janela.w > janela.h) || (!toque && emTelaCheia)
  const tela = useMemo(() => criarTela(deitado ? larguraParaTela(janela.w, janela.h) : RW), [deitado, janela.w, janela.h])
  const telaRef = useRef(tela)
  useEffect(() => { telaRef.current = tela }, [tela])
  useEffect(() => {
    const mudou = () => setEmTelaCheia(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', mudou)
    return () => {
      document.removeEventListener('fullscreenchange', mudou)
      try { screen.orientation?.unlock?.() } catch { /* sem trava */ }
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  // Android aceita trava de paisagem em tela cheia. iPhone não: falha calada.
  const telaCheia = () => {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
    const pedir = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el)
    Promise.resolve(pedir?.())
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape'))
      .catch(() => {})
  }
  const podeTelaCheia = typeof document.documentElement.requestFullscreen === 'function'

  const mudarEtapa = (e: Etapa) => {
    entradaRef.current = { jx: 0, jy: 0, giro: 0, incl: 0, tiro: false, pulso: false, teclas: new Set() }
    ponteiros.current = { mover: null, mirar: null, x: 0, y: 0, inicioEm: 0, arrasto: 0 }
    setOrigemManche(null)
    etapaRef.current = e
    setEtapa(e)
  }

  useEffect(() => () => { vozes.parar(); sfx.dispose() }, [sfx, vozes])

  const [volume, setVolume] = useState(() => lerVolume(CHAVE_VOLUME, 0.6))
  useEffect(() => { sfx.setVolumeMusica(volume) }, [sfx, volume])
  const mudarVolume = (v: number) => {
    setVolume(v)
    try { localStorage.setItem(CHAVE_VOLUME, String(v)) } catch { /* sem storage */ }
  }
  const [volumeVozes, setVolumeVozes] = useState(() => lerVolume(CHAVE_VOLUME_VOZES, 1))
  const volumeVozesRef = useRef(volumeVozes)
  useEffect(() => { volumeVozesRef.current = volumeVozes }, [volumeVozes])
  const mudarVolumeVozes = (v: number) => {
    setVolumeVozes(v)
    try { localStorage.setItem(CHAVE_VOLUME_VOZES, String(v)) } catch { /* sem storage */ }
  }
  const [falas, setFalas] = useState(lerFalas)
  const falasRef = useRef(falas)
  useEffect(() => { falasRef.current = falas }, [falas])
  const mudarFalas = (ligadas: boolean) => {
    setFalas(ligadas)
    falasRef.current = ligadas
    if (!ligadas) vozes.parar()
    try { localStorage.setItem(CHAVE_FALAS, ligadas ? 'ligadas' : 'desligadas') } catch { /* sem storage */ }
  }
  const somMonstroLiberado = () => somDeMonstroLiberado({ falas: falasRef.current, mudo: sfx.mudo(), volume: volumeVozesRef.current })
  // Música acompanha a etapa: toca no jogo, segura na pausa, para fora dele.
  useEffect(() => {
    if (etapa === 'jogando') {
      sfx.musicaCacada.tocar()
      sfx.musicaCacada.retomar()
    } else if (etapa === 'pausado') sfx.musicaCacada.pausar()
    else sfx.musicaCacada.parar()
    if (etapa !== 'jogando') vozes.parar()
  }, [sfx, vozes, etapa])

  const iniciar = () => {
    try { localStorage.setItem(CHAVE_DIFICULDADE, nivel) } catch { /* sem storage */ }
    estadoRef.current = novoEstado(nivel)
    registradoRef.current = false
    hudRef.current = null
    setNovoRecorde(false)
    sfx.start()
    const ctx = sfx.contexto()
    if (ctx) vozes.preparar(ctx, midia.audios)
    mudarEtapa('jogando')
  }

  const registrar = (e: Estado) => {
    if (registradoRef.current) return
    registradoRef.current = true
    const fase = faseDaOnda(e.onda)
    const vigente = gravarRecorde({ score: e.score, onda: fase.ondaNoAndar, andar: fase.andarGlobal + 1, nivel })
    setPartida(p => ({ id: p.id + 1, pontos: e.score, andar: fase.andarGlobal + 1, onda: fase.ondaNoAndar }))
    setRecorde(vigente)
    setNovoRecorde(e.score > 0 && vigente.score === e.score)
  }
  useEffect(() => {
    finalizarRef.current = () => {
      const e = estadoRef.current
      if (e && (etapaRef.current === 'jogando' || etapaRef.current === 'pausado')) registrar(e)
    }
  })
  useEffect(() => () => finalizarRef.current(), [])

  const encerrar = (e: Estado) => {
    mudarEtapa('fim')
    sfx.over()
    registrar(e)
  }
  const abrirConfig = () => {
    finalizarRef.current()
    onConfig()
  }

  useEffect(() => {
    if (etapa !== 'jogando') return
    const cfg = comBonusCelular(DIFICULDADES[nivel], toque)
    let raf = 0
    let ultimo = performance.now()

    const quadro = (instante: number) => {
      const e = estadoRef.current
      if (!e || etapaRef.current !== 'jogando') return
      const dt = Math.min(0.05, (instante - ultimo) / 1000)
      ultimo = instante
      e.tempo += dt * 1000
      const agora = e.tempo
      const mapa = e.arena.mapa

      const ent = entradaRef.current
      const t = ent.teclas
      const frente = (t.has('w') || t.has('arrowup') ? 1 : 0) - (t.has('s') || t.has('arrowdown') ? 1 : 0) - ent.jy
      const lado = Number(t.has('d')) - Number(t.has('a')) + ent.jx
      const giro = Number(t.has('arrowright')) - Number(t.has('arrowleft'))
      const escala = VEL_JOGADOR * dt / Math.max(1, Math.hypot(frente, lado))
      const anterior = e.jogador
      e.jogador = andar(anterior, frente * escala, giro * VEL_GIRO * dt + ent.giro, lado * escala, mapa)
      const deslocamento = Math.hypot(e.jogador.x - anterior.x, e.jogador.y - anterior.y)
      e.distanciaPasso += deslocamento
      if (e.distanciaPasso >= 0.67) {
        e.distanciaPasso -= 0.67
        sfx.passo()
      }
      const inclTeclas = (Number(t.has('r')) - Number(t.has('f'))) * VEL_INCLINAR * dt
      e.jogador = inclinar(e.jogador, ent.incl + inclTeclas)
      ent.giro = 0
      ent.incl = 0
      const atacou = ent.tiro || ent.pulso || t.has(' ')
      ent.pulso = false
      if (atacou && agora >= e.proximoTiroEm) {
        const arma = e.arsenal.atual
        const equipamento = ARMAS[arma]
        e.ataque = arma
        e.ataqueEm = agora
        e.golpes += 1
        e.proximoTiroEm = agora + equipamento.intervalo
        e.arsenal = gastar(e.arsenal)
        sfx.tiro(arma)
        const { acertou } = atirar(e.jogador, e.inimigos, mapa, equipamento.alcance, equipamento.raio)
        if (acertou !== null) {
          const alvo = e.inimigos.find(i => i.id === acertou)!
          alvo.vida -= equipamento.dano
          e.acertos.set(alvo.id, agora + PISCAR_ACERTO_MS)
          if (alvo.vida <= 0) {
            e.inimigos = e.inimigos.filter(i => i.id !== acertou)
            e.acertos.delete(alvo.id)
            e.ultimoSomVivo.delete(alvo.id)
            const somMorte = monstrosRef.current.get(alvo.tipo)?.somMorte
            if (somMorte && somMonstroLiberado() && sonsRef.current.mortes < MAX_SONS_MORTE) {
              const ang = difAngulo(Math.atan2(alvo.y - e.jogador.y, alvo.x - e.jogador.x), e.jogador.ang)
              const dist = Math.hypot(alvo.x - e.jogador.x, alvo.y - e.jogador.y)
              if (vozes.tocarSom(somMorte.id, dist, ang, volumeVozesRef.current, ALCANCE_SOM_MORTE, () => { sonsRef.current.mortes -= 1 })) {
                sonsRef.current.mortes += 1
              }
            }
            e.score += pontosAbate(alvo.tipo, cfg)
            sfx.skull()
            const chance = Math.random()
            const tipo = ehChefe(alvo.tipo) || chance < 0.32 ? armaAleatoria()
              : chance < 0.32 + CHANCE_COXINHA ? 'cura' : null
            if (tipo) {
              e.itens.push({ tipo, ...posicaoDoDrop(e.jogador, alvo, mapa) })
              if (e.itens.length > 20) e.itens.shift()
            }
          }
        }
      }

      const celula = Math.floor(e.jogador.y) * mapa[0].length + Math.floor(e.jogador.x)
      if (celula !== e.celulaJogador) {
        e.celulaJogador = celula
        e.rotas = rotasAte(e.jogador, mapa)
      }
      const mov = moverInimigos(e.inimigos, e.jogador, cfg, dt, agora, mapa, e.rotas)
      e.inimigos = mov.inimigos.concat(mov.invocados)
      e.projeteis.push(...mov.disparos)
      for (const x of mov.explosoes) e.explosoes.push({ x: x.x, y: x.y, ate: agora + 350 })
      if (mov.explosoes.length) { e.explosoes = e.explosoes.filter(x => x.ate > agora); sfx.hit() }
      const tiros = avancarProjeteis(e.projeteis, e.jogador, dt, mapa)
      e.projeteis = tiros.projeteis
      const dano = mov.dano + tiros.dano
      if (dano > 0) {
        e.jogador = { ...e.jogador, vida: e.jogador.vida - dano }
        e.danoAte = agora + 300
        if (agora >= e.proximaDorEm) {
          e.proximaDorEm = agora + 420
          sfx.dor()
        }
      }

      // Som do monstro configurado: repete no intervalo dele enquanto está perto.
      if (somMonstroLiberado()) {
        const candidatos: { id: number; dist: number; som: string; ang: number }[] = []
        for (const i of e.inimigos) {
          const m = monstrosRef.current.get(i.tipo)
          if (!m?.somVivo) continue
          if (!somVivoDevido(i, e.jogador, e.ultimoSomVivo.get(i.id), m.intervaloMs, agora)) continue
          candidatos.push({
            id: i.id, som: m.somVivo.id,
            dist: Math.hypot(i.x - e.jogador.x, i.y - e.jogador.y),
            ang: difAngulo(Math.atan2(i.y - e.jogador.y, i.x - e.jogador.x), e.jogador.ang),
          })
        }
        for (const id of escolherSonsVivos(candidatos, sonsRef.current.vivos, MAX_SONS_VIVOS)) {
          const c = candidatos.find(k => k.id === id)!
          if (vozes.tocarSom(c.som, c.dist, c.ang, volumeVozesRef.current, DIST_SOM_VIVO, () => { sonsRef.current.vivos -= 1 })) {
            sonsRef.current.vivos += 1
            e.ultimoSomVivo.set(id, agora)
          }
        }
      }

      // Fala: o bicho mais perto que ainda não falou nesta onda, um por vez.
      // Quem tem som próprio de vivo fica fora: senão fala duas vezes.
      if (vozes.temClipes() && !vozes.ocupada() && somMonstroLiberado()) {
        const falantes = e.inimigos.filter(i => !monstrosRef.current.get(i.tipo)?.somVivo)
        const quem = quemFala(falantes, e.jogador, e.falados, agora, e.ultimaFalaEm)
        if (quem !== null) {
          const b = e.inimigos.find(i => i.id === quem)!
          const ang = difAngulo(Math.atan2(b.y - e.jogador.y, b.x - e.jogador.x), e.jogador.ang)
          if (vozes.falar(quem, Math.hypot(b.x - e.jogador.x, b.y - e.jogador.y), ang, volumeVozesRef.current)) {
            e.falados.add(quem)
            e.ultimaFalaEm = agora
          }
        }
      }

      e.itens = e.itens.filter(it => {
        if (Math.hypot(it.x - e.jogador.x, it.y - e.jogador.y) > 0.5) return true
        if (it.tipo === 'cura') {
          if (e.jogador.vida >= cfg.vidaJogador) return true
          e.jogador.vida = Math.min(cfg.vidaJogador, e.jogador.vida + CURA_COXINHA)
        } else {
          if (cheia(e.arsenal, it.tipo)) return true
          e.arsenal = coletar(e.arsenal, it.tipo)
        }
        sfx.life()
        return false
      })

      // Drop aleatório no chão: arma ou coxinha num ponto livre, longe do jogador.
      if (devoSoltarDrop(agora, e.ultimoDropEm, e.itens.filter(it => it.chao).length, DROPS_CHAO, e.sorteioDrop)) {
        e.ultimoDropEm = agora
        e.sorteioDrop = Math.random()
        const d = sortearDropNoChao(mapa, e.jogador, e.itens, Math.random)
        if (d) {
          e.itens.push({ ...d, chao: true })
          if (e.itens.length > 20) e.itens.shift()
          e.aviso = d.tipo === 'cura' ? '🍗 COXINHA NO MAPA' : '📦 ARMA NO MAPA'
          e.avisoAte = agora + 1200
          sfx.stage()
        }
      }

      if (e.inimigos.length === 0) {
        if (e.proximaOndaEm === 0) {
          e.score += bonusOnda(e.onda, cfg)
          e.proximaOndaEm = agora + PAUSA_ENTRE_ONDAS_MS
          e.aviso = `ONDA ${e.onda} LIMPA!`
          e.avisoAte = e.proximaOndaEm
          sfx.stage()
        } else if (agora >= e.proximaOndaEm) {
          e.onda += 1
          e.proximaOndaEm = 0
          const fase = faseDaOnda(e.onda)
          // Andar novo: mapa novo, jogador volta à entrada e o chão é varrido.
          if (fase.arena !== e.arena) {
            e.arena = fase.arena
            e.jogador = { ...e.jogador, x: INICIO.x, y: INICIO.y, ang: INICIO.ang }
            e.itens = []
            e.projeteis = []
            e.celulaJogador = -1
          }
          e.inimigos = montarOnda(e.onda, cfg, e.jogador, e.semente, e.arena.mapa)
          e.falados = new Set()
          e.ultimoSomVivo = new Map()
          e.aviso = fase.ondaNoAndar === 1 ? `ANDAR ${fase.andarGlobal + 1} · ${fase.arena.nome.toUpperCase()}`
            : fase.temChefe ? `ONDA ${fase.ondaNoAndar} · CHEFE!` : `ONDA ${fase.ondaNoAndar}/${fase.ondasNoAndar}`
          e.avisoAte = agora + 1800
        }
      }

      // Contexto lido a cada quadro: girar o celular troca a largura do canvas.
      const ctx = canvasRef.current?.getContext('2d')
      if (ctx) desenhar(ctx, e, agora, deslocamento > 0, telaRef.current, fotosRef.current)

      const h: Hud = { score: e.score, vida: Math.max(0, e.jogador.vida), vidaMax: cfg.vidaJogador, onda: faseDaOnda(e.onda).ondaNoAndar, andar: faseDaOnda(e.onda).andarGlobal + 1, restam: e.inimigos.length, arsenal: e.arsenal }
      const ant = hudRef.current
      if (!ant || ant.score !== h.score || ant.vida !== h.vida || ant.onda !== h.onda || ant.andar !== h.andar || ant.restam !== h.restam || ant.arsenal !== h.arsenal) {
        hudRef.current = h
        setHud(h)
      }

      if (e.jogador.vida <= 0) {
        void encerrar(e)
        return
      }
      raf = requestAnimationFrame(quadro)
    }
    raf = requestAnimationFrame(quadro)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- o loop só reinicia ao entrar/sair do jogo
  }, [etapa])

  useEffect(() => {
    const baixo = (ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase()
      if (k === 'escape' || k === 'p') {
        if (ev.repeat) return
        if (etapaRef.current === 'jogando') mudarEtapa('pausado')
        else if (etapaRef.current === 'pausado') mudarEtapa('jogando')
        return
      }
      if (etapaRef.current !== 'jogando') return
      const e = estadoRef.current
      // Só no ?demo=1 (dev): K encerra a partida com pontos, para testar o fim de jogo.
      if (modoDemo && k === 'k' && e) { e.score = Math.max(e.score, 1234); e.jogador = { ...e.jogador, vida: 0 }; return }
      const indice = Number(k) - 1
      if (e && ORDEM_ARMAS[indice]) { e.arsenal = trocar(e.arsenal, ORDEM_ARMAS[indice]); return }
      if (e && (k === 'q' || k === 'e')) { e.arsenal = proximaArma(e.arsenal, k === 'e' ? 1 : -1); return }
      entradaRef.current.teclas.add(k)
      if (k === ' ' || k.startsWith('arrow')) ev.preventDefault()
    }
    const cima = (ev: KeyboardEvent) => { entradaRef.current.teclas.delete(ev.key.toLowerCase()) }
    const oculto = () => { if (document.hidden && etapaRef.current === 'jogando') mudarEtapa('pausado') }
    const perderFoco = () => { if (etapaRef.current === 'jogando') mudarEtapa('pausado') }
    window.addEventListener('blur', perderFoco)
    window.addEventListener('keydown', baixo)
    window.addEventListener('keyup', cima)
    document.addEventListener('visibilitychange', oculto)
    return () => {
      window.removeEventListener('blur', perderFoco)
      window.removeEventListener('keydown', baixo)
      window.removeEventListener('keyup', cima)
      document.removeEventListener('visibilitychange', oculto)
    }
  }, [])

  // PC: o clique trava o ponteiro no canvas. Mouse mira, botão esquerdo atira, rodinha troca a arma.
  // Esc solta o ponteiro e pausa, como nos jogos de tiro.
  const [travado, setTravado] = useState(false)
  const travarMouse = () => {
    const c = canvasRef.current
    if (!c || document.pointerLockElement === c || typeof c.requestPointerLock !== 'function') return
    const r = c.requestPointerLock() as unknown as Promise<void> | undefined
    r?.catch?.(() => undefined)
  }
  useEffect(() => {
    if (etapa !== 'jogando') {
      if (document.pointerLockElement) document.exitPointerLock()
      return
    }
    const preso = () => document.pointerLockElement !== null && document.pointerLockElement === canvasRef.current
    const mudou = () => {
      setTravado(preso())
      if (!preso() && etapaRef.current === 'jogando') mudarEtapa('pausado')
    }
    const mover = (ev: MouseEvent) => {
      if (!preso()) return
      const { giro, incl } = olharComMouse(ev.movementX, ev.movementY)
      entradaRef.current.giro += giro
      entradaRef.current.incl += incl
    }
    const apertar = (ev: MouseEvent) => { if (preso() && ev.button === 0) entradaRef.current.tiro = true }
    const soltarBotao = (ev: MouseEvent) => { if (ev.button === 0) entradaRef.current.tiro = false }
    const rodinha = (ev: WheelEvent) => {
      const e = estadoRef.current
      if (!preso() || !e || ev.deltaY === 0) return
      ev.preventDefault()
      e.arsenal = proximaArma(e.arsenal, ev.deltaY > 0 ? 1 : -1)
    }
    document.addEventListener('pointerlockchange', mudou)
    document.addEventListener('mousemove', mover)
    document.addEventListener('mousedown', apertar)
    document.addEventListener('mouseup', soltarBotao)
    document.addEventListener('wheel', rodinha, { passive: false })
    return () => {
      document.removeEventListener('pointerlockchange', mudou)
      document.removeEventListener('mousemove', mover)
      document.removeEventListener('mousedown', apertar)
      document.removeEventListener('mouseup', soltarBotao)
      document.removeEventListener('wheel', rodinha)
    }
  }, [etapa])

  // Cada controle mantém a posse do próprio ponteiro.
  const RAIO_MANCHE = 48
  const centroManche = useRef({ x: 0, y: 0 })
  const moverManche = (ev: ReactPointerEvent) => {
    const dx = ev.clientX - centroManche.current.x
    const dy = ev.clientY - centroManche.current.y
    const d = Math.hypot(dx, dy)
    const k = d > RAIO_MANCHE ? RAIO_MANCHE / d : 1
    const x = (dx * k) / RAIO_MANCHE
    const y = (dy * k) / RAIO_MANCHE
    // Zona morta radial: diagonal não trava num eixo só.
    const ativo = Math.hypot(x, y) >= 0.15
    entradaRef.current.jx = ativo ? x : 0
    entradaRef.current.jy = ativo ? y : 0
    posicionarKnob(x * RAIO_MANCHE, y * RAIO_MANCHE)
  }
  const posicionarKnob = (x: number, y: number) => {
    const k = deitado ? 1 : 0.63
    if (knobRef.current) knobRef.current.style.transform = `translate(calc(-50% + ${x * k}px), calc(-50% + ${y * k}px))`
  }
  const soltarManche = () => {
    entradaRef.current.jx = 0
    entradaRef.current.jy = 0
    posicionarKnob(0, 0)
    setOrigemManche(null)
  }
  const soltar = (ev: ReactPointerEvent, controle: 'mover' | 'mirar') => {
    if (ponteiros.current[controle] !== ev.pointerId) return
    ponteiros.current[controle] = null
    if (controle === 'mover') soltarManche()
  }

  const eventosMover = {
    onPointerDown: (ev: ReactPointerEvent) => {
      if (ev.pointerType === 'mouse') { travarMouse(); return }
      if (ponteiros.current.mover !== null) return
      ponteiros.current.mover = ev.pointerId
      centroManche.current = { x: ev.clientX, y: ev.clientY }
      const r = ev.currentTarget.getBoundingClientRect()
      setOrigemManche({ x: ev.clientX - r.left, y: ev.clientY - r.top })
      ev.currentTarget.setPointerCapture(ev.pointerId)
    },
    onPointerMove: (ev: ReactPointerEvent) => { if (ponteiros.current.mover === ev.pointerId) moverManche(ev) },
    onPointerUp: (ev: ReactPointerEvent) => soltar(ev, 'mover'),
    onPointerCancel: (ev: ReactPointerEvent) => soltar(ev, 'mover'),
    onLostPointerCapture: (ev: ReactPointerEvent) => soltar(ev, 'mover'),
  }
  const eventosMirar = {
    onPointerDown: (ev: ReactPointerEvent) => {
      if (ev.pointerType === 'mouse') { travarMouse(); return }
      if (ponteiros.current.mirar !== null) return
      Object.assign(ponteiros.current, { mirar: ev.pointerId, x: ev.clientX, y: ev.clientY, inicioEm: ev.timeStamp, arrasto: 0 })
      ev.currentTarget.setPointerCapture(ev.pointerId)
    },
    onPointerMove: (ev: ReactPointerEvent) => {
      const p = ponteiros.current
      if (p.mirar !== ev.pointerId) return
      const dx = ev.clientX - p.x
      const dy = ev.clientY - p.y
      entradaRef.current.giro += dx * 0.012
      entradaRef.current.incl -= dy * 0.005
      p.arrasto += Math.hypot(dx, dy)
      p.x = ev.clientX
      p.y = ev.clientY
    },
    onPointerUp: (ev: ReactPointerEvent) => {
      const p = ponteiros.current
      if (p.mirar === ev.pointerId && p.arrasto < TAP_PX && ev.timeStamp - p.inicioEm < TAP_MS) atirarComTap()
      soltar(ev, 'mirar')
    },
    onPointerCancel: (ev: ReactPointerEvent) => soltar(ev, 'mirar'),
    onLostPointerCapture: (ev: ReactPointerEvent) => soltar(ev, 'mirar'),
  }
  // Metralhadora: um tap solta uma rajada curta; as outras dão um disparo.
  const atirarComTap = () => {
    const ent = entradaRef.current
    ent.pulso = true
    if (estadoRef.current?.arsenal.atual !== 'metralhadora') return
    ent.tiro = true
    window.setTimeout(() => { ent.tiro = false }, RAJADA_TAP_MS)
  }
  const escolherArma = (arma: Arma) => {
    const e = estadoRef.current
    if (e) e.arsenal = trocar(e.arsenal, arma)
  }
  const iconeSobreposto: CSSProperties = {
    width: 40, height: 40, borderRadius: 10, display: 'grid', placeItems: 'center', cursor: 'pointer',
    background: '#0008', border: '1px solid #ffffff33', color: '#fff',
  }

  const botao = (cor: string): CSSProperties => ({
    border: `1px solid ${cor}80`, background: `${cor}26`, color: cor,
    borderRadius: 10, padding: '12px 16px', fontSize: 15, fontWeight: 800,
    cursor: 'pointer', fontFamily: 'inherit',
  })

  // Deitado: coluna no canto de baixo à direita. Em pé: faixa entre a cena e os
  // controles. Nunca por cima das mãos.
  const barraArmas = (
    <div style={deitado
      ? { position: 'absolute', right: 'calc(env(safe-area-inset-right) + 44px)', bottom: 'calc(env(safe-area-inset-bottom) + 16px)', display: 'flex', flexDirection: 'column', gap: 4, zIndex: 2 }
      : { display: 'flex', justifyContent: 'center', gap: 4, padding: '6px 12px 0', flexShrink: 0 }}>
      {ORDEM_ARMAS.map((arma, i) => {
                  const ativa = hud.arsenal.atual === arma
                  const usavel = podeUsar(hud.arsenal, arma)
                  return (
                    <button
                      key={arma}
                      type="button"
                      aria-label={`${ARMAS[arma].nome}${arma === 'soco' ? '' : `, ${hud.arsenal.municao[arma]} de munição`}`}
                      aria-pressed={ativa}
                      disabled={!usavel}
                      onPointerDown={ev => { ev.stopPropagation(); escolherArma(arma) }}
                      style={{
                        ...HUD_TEXTO, minWidth: 46, padding: '4px 6px', borderRadius: 6, cursor: usavel ? 'pointer' : 'default',
                        fontSize: 10, lineHeight: 1.15, touchAction: 'none',
                        background: ativa ? '#e8c27a33' : '#0007',
                        border: `1px solid ${ativa ? '#e8c27a' : '#ffffff22'}`,
                        color: usavel ? (ativa ? '#ffd88a' : '#ddd') : '#ffffff40',
                      }}
                    >
                      <div>{i + 1} {ARMAS[arma].sigla}</div>
                      <div style={{ fontSize: 12 }}>{arma === 'soco' ? '∞' : hud.arsenal.municao[arma]}</div>
                    </button>
                  )
                })}
    </div>
  )

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 120, background: MG.page, color: MG.ink,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
      userSelect: 'none', WebkitUserSelect: 'none', overflowY: 'auto',
    }}>
      {!(deitado && etapa !== 'menu') && <header style={{
        width: '100%', maxWidth: 600, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
        padding: '10px 16px', borderBottom: `1px solid ${MG.line}`,
      }}>
        <span style={{ fontWeight: 800, fontSize: 15 }}>🎯 VANIFPS</span>
        {etapa !== 'menu' && (
          <span style={{ fontSize: 12, color: MG.muted }}>
            Andar {hud.andar} · Onda {hud.onda} · {hud.score.toLocaleString('pt-BR')} pts
          </span>
        )}
        <span style={{ flex: 1 }} />
        {podeTelaCheia && etapa !== 'menu' && (
          <button
            aria-label={toque ? 'Jogar deitado' : 'Tela cheia'}
            onClick={telaCheia}
            style={{ background: 'none', border: 'none', color: MG.ink, cursor: 'pointer', display: 'flex' }}
          >
            {toque ? <RotateCw size={20} /> : <Maximize size={20} />}
          </button>
        )}
        {(etapa === 'jogando' || etapa === 'pausado') && (
          <button
            aria-label={etapa === 'jogando' ? 'Pausar' : 'Continuar'}
            onClick={() => mudarEtapa(etapa === 'jogando' ? 'pausado' : 'jogando')}
            style={{ background: 'none', border: 'none', color: MG.ink, cursor: 'pointer', display: 'flex' }}
          >
            {etapa === 'jogando' ? <Pause size={20} /> : <Play size={20} />}
          </button>
        )}
        <button aria-label="Configurar" onClick={abrirConfig} style={{ background: 'none', border: 'none', color: MG.muted, cursor: 'pointer', display: 'flex', opacity: 0.6 }}>
          <Settings size={18} />
        </button>
      </header>}

      {etapa === 'menu' ? (
        <main style={{ width: '100%', maxWidth: 480, padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 13, color: MG.muted, lineHeight: 1.5 }}>
            Eles tomaram a granja. Cada andar tem 4 ondas, e a última traz um chefe. Pasto e Silos são a céu aberto. Depois do último andar, tudo recomeça mais difícil.
            Passe sobre as caixas para pegar armas e munição. Cada arma tem a sua munição. Troque de arma quando quiser, e use o soco-inglês para poupar bala. Coxinhas recuperam vida. Armas e coxinhas também aparecem pelo chão, de tempos em tempos.
          </p>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: MG.muted, marginBottom: 8 }}>Dificuldade:{toque ? ` (no celular, os pontos valem ×${BONUS_CELULAR.toLocaleString('pt-BR')})` : ''}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(Object.keys(DIFICULDADES) as NivelDificuldade[]).map(n => {
                const cfg = DIFICULDADES[n]
                const ativo = n === nivel
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => setNivel(n)}
                    style={{
                      padding: '12px 8px', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                      color: MG.ink, background: ativo ? '#ef444426' : MG.surface,
                      border: `1px solid ${ativo ? '#ef444480' : MG.line}`,
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{cfg.rotulo}</div>
                    <div style={{ fontSize: 11, color: MG.muted, marginTop: 2 }}>pontos ×{(toque ? cfg.multPontos * BONUS_CELULAR : cfg.multPontos).toLocaleString('pt-BR')}</div>
                  </button>
                )
              })}
            </div>
          </div>
          <VolumeMusica valor={volume} onChange={mudarVolume} />
          {midia.audios.length > 0 && <FalasMonstros ligadas={falas} onChange={mudarFalas} />}
          {midia.audios.length > 0 && falas && <VolumeVozes valor={volumeVozes} onChange={mudarVolumeVozes} />}
          {podeTelaCheia && (
            <button type="button" onClick={() => { telaCheia(); iniciar() }} style={{ ...botao('#ef4444'), width: '100%' }}>
              {toque ? 'Jogar deitado (tela cheia)' : 'Jogar em tela cheia'}
            </button>
          )}
          <button type="button" onClick={iniciar} style={{ ...botao(podeTelaCheia ? MG.accent : '#ef4444'), width: '100%' }}>
            {!podeTelaCheia ? 'Começar' : toque ? 'Jogar em pé' : 'Jogar na janela'}
          </button>
          <button type="button" onClick={onInicio} style={{ ...botao(MG.muted), width: '100%' }}>
            Início
          </button>
          <p style={{ margin: 0, fontSize: 12, color: MG.muted, lineHeight: 1.5 }}>
            {toque && !podeTelaCheia ? 'No iPhone, desligue o bloqueio de rotação e deite o celular. ' : ''}Polegar esquerdo: mova-se para qualquer lado. Polegar direito: arraste para mirar para os lados, para cima e para baixo, e toque para atirar. Os voadores ficam no alto e os pequenos correm rente ao chão. No PC, clique na tela para mirar com o mouse: WASD anda, o botão esquerdo atira, a rodinha troca a arma e Esc pausa. Sem mouse, use as setas ← →, R/F para olhar para cima e para baixo, e Espaço para atirar. Teclas 1 a 4 ou Q/E trocam a arma.
          </p>
          <RecordeLocal recorde={recorde} />
        </main>
      ) : (
        <>
          {/* O mesmo div e o mesmo canvas nos dois layouts: girar o celular não remonta o jogo. */}
          <div style={deitado
            ? { position: 'fixed', inset: 0, zIndex: 1, background: '#000', touchAction: 'none' }
            : { position: 'relative', width: '100%', maxWidth: 'min(600px, calc((100dvh - 200px) * 4 / 3))', marginTop: 'auto', marginBottom: etapa === 'jogando' ? 0 : 'auto', flexShrink: 0 }}>
            <canvas
              ref={canvasRef}
              onPointerDown={(ev) => { if (ev.pointerType === 'mouse' && etapa === 'jogando') travarMouse() }}
              width={tela.rw}
              height={RH}
              style={deitado
                ? { width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated', background: '#000' }
                : { width: '100%', aspectRatio: `${RW} / ${RH}`, display: 'block', imageRendering: 'pixelated', background: '#000' }}
            />

            {deitado && etapa === 'jogando' && (
              <>
                {/* Metade esquerda: o manche nasce onde o polegar encosta. */}
                <div {...eventosMover} aria-label="Movimento" style={{ position: 'absolute', left: 0, top: 56, bottom: 0, width: '45%', touchAction: 'none' }}>
                  {origemManche ? (
                    <div style={{
                      position: 'absolute', left: origemManche.x, top: origemManche.y, width: 112, height: 112,
                      transform: 'translate(-50%, -50%)', borderRadius: '50%', pointerEvents: 'none',
                      background: '#ffffff14', border: '1px solid #ffffff40',
                    }}>
                      <div ref={knobRef} style={{
                        position: 'absolute', left: '50%', top: '50%', width: 48, height: 48, borderRadius: '50%',
                        transform: 'translate(-50%, -50%)',
                        background: '#ffffff40', border: '1px solid #ffffff80',
                      }} />
                    </div>
                  ) : toque && (
                    <div style={{
                      position: 'absolute', left: 'calc(env(safe-area-inset-left) + 40px)', bottom: 28, width: 96, height: 96,
                      borderRadius: '50%', border: '1px dashed #ffffff33', pointerEvents: 'none',
                      display: 'grid', placeItems: 'center', color: '#ffffff66', fontSize: 11, fontWeight: 700,
                    }}>MOVER</div>
                  )}
                </div>
                {/* Resto da tela: arrastar mira, tap atira. */}
                <div {...eventosMirar} aria-label="Mirar e atirar" style={{ position: 'absolute', left: '45%', right: 0, top: 56, bottom: 0, touchAction: 'none' }} />
              </>
            )}

            {!toque && etapa === 'jogando' && !travado && (
              <div style={{
                position: 'absolute', left: '50%', top: '30%', transform: 'translateX(-50%)', pointerEvents: 'none',
                background: '#000a', color: '#fff', fontSize: 13, fontWeight: 700, padding: '6px 12px', borderRadius: 8,
              }}>Clique na tela para mirar com o mouse</div>
            )}

            {/* HUD mínimo: vida e onda num canto, armas embaixo. Nada que tape a mira. */}
            <div style={{
              position: 'absolute', pointerEvents: 'none', ...HUD_TEXTO,
              ...(deitado ? { left: 'calc(env(safe-area-inset-left) + 12px)', top: 10 } : { left: 8, top: 6 }),
            }}>
              <BarraVida vida={hud.vida} max={hud.vidaMax} largura={deitado ? 170 : 120} />
              <div style={{ fontSize: 10, color: '#e8c27a', marginTop: 2 }}>
                ANDAR {hud.andar} · ONDA {hud.onda} · 🎯 {hud.restam} · {hud.score.toLocaleString('pt-BR')}
              </div>
            </div>
            {deitado && etapa === 'jogando' && barraArmas}

            {deitado && (
              <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8 }}>
                {(etapa === 'jogando' || etapa === 'pausado') && (
                  <button type="button" aria-label={etapa === 'jogando' ? 'Pausar' : 'Continuar'} style={iconeSobreposto}
                    onClick={() => mudarEtapa(etapa === 'jogando' ? 'pausado' : 'jogando')}>
                    {etapa === 'jogando' ? <Pause size={18} /> : <Play size={18} />}
                  </button>
                )}
                {podeTelaCheia && !emTelaCheia && (
                  <button type="button" aria-label="Tela cheia" style={iconeSobreposto} onClick={telaCheia}>
                    <Maximize size={18} />
                  </button>
                )}
                <button type="button" aria-label="Configurar" style={{ ...iconeSobreposto, opacity: 0.5 }} onClick={abrirConfig}>
                  <Settings size={16} />
                </button>
              </div>
            )}

            {etapa !== 'jogando' && (
              <div style={{
                position: 'absolute', inset: 0, background: '#000b',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16,
              }}>
                {etapa === 'pausado' ? (
                  <>
                    <button type="button" onClick={() => mudarEtapa('jogando')} style={botao(MG.accent)}>Continuar</button>
                    <div style={{ width: 'min(260px, 80%)', display: 'grid', gap: 10 }}>
                      <VolumeMusica valor={volume} onChange={mudarVolume} />
                      {midia.audios.length > 0 && <FalasMonstros ligadas={falas} onChange={mudarFalas} />}
                      {midia.audios.length > 0 && falas && <VolumeVozes valor={volumeVozes} onChange={mudarVolumeVozes} />}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>FIM DE JOGO</div>
                    <div style={{ fontSize: 14, color: MG.muted }}>
                      Onda {hud.onda} · {hud.score.toLocaleString('pt-BR')} pts · {DIFICULDADES[nivel].rotulo}
                    </div>
                    {novoRecorde && <div style={{ fontSize: 13, fontWeight: 800, color: '#ffd88a' }}>🏆 Novo recorde!</div>}
                    <SalvarNoRanking key={partida.id} pontos={partida.pontos} andar={partida.andar} onda={partida.onda} dificuldade={nivel} corBotao={MG.accent} />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={iniciar} style={botao('#ef4444')}>Jogar de novo</button>
                      <button type="button" onClick={() => mudarEtapa('menu')} style={botao(MG.accent)}>Menu</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {!deitado && etapa === 'jogando' && barraArmas}
          {!deitado && etapa === 'jogando' && (
            <div style={{
              width: '100%', maxWidth: 600, flexShrink: 0, minHeight: 'clamp(80px, 15dvh, 112px)', marginBottom: 'auto',
              display: 'flex', alignItems: 'stretch', padding: '8px 12px',
              gap: 8, touchAction: 'none',
            }}>
              <div
                {...eventosMover}
                aria-label="Movimento"
                style={{
                  flex: 1, position: 'relative', touchAction: 'none', borderRadius: 16,
                  background: MG.surface, border: `1px solid ${MG.lineStrong}`,
                }}
              >
                <div ref={knobRef} style={{
                  position: 'absolute', left: '50%', top: '50%', width: 34, height: 34, borderRadius: '50%',
                  transform: 'translate(-50%, -50%)',
                  background: MG.card, border: `1px solid ${MG.muted}`, pointerEvents: 'none',
                }} />
              </div>
              <div
                {...eventosMirar}
                aria-label="Mirar e atirar"
                style={{
                  flex: 1.4, display: 'grid', placeItems: 'center', touchAction: 'none', borderRadius: 16, textAlign: 'center',
                  border: `1px solid ${MG.lineStrong}`, color: MG.muted, fontSize: 12, fontWeight: 700, lineHeight: 1.4,
                }}
              >ARRASTE: MIRA ↔ ↕<br />TOQUE: ATIRA</div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function VolumeMusica({ valor, onChange }: { valor: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 700, color: MG.ink }}>
      <span>🎵 Música: {valor === 0 ? 'desligada' : `${Math.round(valor * 100)}%`}</span>
      <input
        type="range" min={0} max={1} step={0.05} value={valor}
        onChange={ev => onChange(Number(ev.target.value))}
        aria-label="Volume da música"
        style={{ width: '100%', accentColor: '#ef4444' }}
      />
    </label>
  )
}

function VolumeVozes({ valor, onChange }: { valor: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 700, color: MG.ink }}>
      <span>🗣️ Vozes: {valor === 0 ? 'desligadas' : `${Math.round(valor * 100)}%`}</span>
      <input
        type="range" min={0} max={1} step={0.05} value={valor}
        onChange={ev => onChange(Number(ev.target.value))}
        aria-label="Volume das vozes"
        style={{ width: '100%', accentColor: '#ef4444' }}
      />
    </label>
  )
}

function FalasMonstros({ ligadas, onChange }: { ligadas: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13, fontWeight: 700, color: MG.ink, cursor: 'pointer' }}>
      <span>👹 Falas dos monstros: {ligadas ? 'ligadas' : 'desligadas'}</span>
      <input
        type="checkbox" role="switch" checked={ligadas}
        onChange={ev => onChange(ev.target.checked)}
        aria-label="Falas dos monstros"
        style={{ width: 20, height: 20, accentColor: '#ef4444', cursor: 'pointer', flexShrink: 0 }}
      />
    </label>
  )
}

function RecordeLocal({ recorde }: { recorde: Recorde | null }) {
  return (
    <div style={{ background: MG.surface, border: `1px solid ${MG.line}`, borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>🏆 SEU RECORDE</div>
      {recorde ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span>Andar {recorde.andar} · Onda {recorde.onda} · {DIFICULDADES[recorde.nivel]?.rotulo ?? ''}</span>
          <span style={{ fontWeight: 700 }}>{recorde.score.toLocaleString('pt-BR')}</span>
        </div>
      ) : (
        <div style={{ fontSize: 12, color: MG.muted }}>Nenhuma partida ainda. Comece agora!</div>
      )}
    </div>
  )
}
