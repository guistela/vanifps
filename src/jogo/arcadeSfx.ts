/**
 * Áudio do jogo: beeps curtos, tiros sintetizados e a trilha de fundo.
 * AudioContext só nasce após gesto do usuário; qualquer falha é silenciosa.
 */

// Trilha do arcade: 32 passos, duas seções que se alternam. 0 = silêncio.
// A anterior tinha 16 passos e ganho 0,007 na melodia — tocava, mas ninguém ouvia.
const melody = [
  // A — tema
  659, 0, 587, 659, 784, 0, 659, 587, 523, 0, 587, 659, 523, 0, 494, 0,
  // B — resposta, uma quarta acima
  880, 0, 784, 880, 1047, 0, 880, 784, 659, 0, 784, 880, 659, 0, 587, 0,
]
const bass = [
  110, 0, 110, 0, 146.8, 0, 146.8, 0, 98, 0, 98, 0, 123.5, 0, 123.5, 0,
  110, 0, 110, 0, 146.8, 0, 146.8, 0, 164.8, 0, 164.8, 0, 123.5, 0, 123.5, 0,
]
/** Bumbo nos tempos fortes; caixa no 2 e no 4. */
const kick = [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
              1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0]
const hat = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0,
             0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1]

/** Beeps curtos — AudioContext só após gesto; falha silenciosa. */
import { passosDevidos, type EstadoAgenda } from './arcadeScheduler'
import { DURACAO_PASSO_CACADA, passoCacada } from './cacadaMusica'

/**
 * Ressonador de 2 polos com ganho ~1 no pico. Banda em Hz. Serve de formante
 * na voz e de corpo da sola no passo.
 */
function ressonador(freq: number, banda: number, sr: number) {
  const w = (2 * Math.PI * freq) / sr
  const r = Math.exp((-Math.PI * banda) / sr)
  const a1 = 2 * r * Math.cos(w)
  const a2 = -r * r
  const g = (1 - r) * 2 * Math.sin(w)
  let y1 = 0
  let y2 = 0
  return (x: number) => {
    const y = g * x + a1 * y1 + a2 * y2
    y2 = y1
    y1 = y
    return y
  }
}

const ruidoBranco = () => Math.random() * 2 - 1

/** Bota de couro em piso duro: calcanhar grave, sola estalando logo depois e um rangido fraco. */
function sintetizaPasso(d: Float32Array, sr: number, pe: 0 | 1) {
  const dur = d.length / sr
  // Pé direito sai um pouco mais agudo e com a sola mais atrasada.
  const tom = pe ? 1.07 : 1
  const atrasoSola = (pe ? 0.034 : 0.027) + Math.random() * 0.006
  const fSola = (pe ? 2000 : 1700) * (0.92 + Math.random() * 0.16)
  const chiado = ressonador(fSola, 900, sr)
  const corpo = ressonador(fSola * 0.5, 140, sr)
  const fRangido = (1150 + Math.random() * 200) * tom
  const taxaRangido = 170 + Math.random() * 70
  let grave = 0
  let faseRangido = 0
  let desdePulso = 1
  for (let i = 0; i < d.length; i++) {
    const t = i / sr
    const branco = ruidoBranco()
    grave += (branco - grave) * 0.08
    const calcanhar = (Math.sin(2 * Math.PI * (92 * tom * t - 160 * t * t)) * 0.9 + grave * 0.7)
      * Math.min(1, t * 900) * Math.exp(-48 * t)
    const ts = t - atrasoSola
    const excita = ts >= 0 ? branco * Math.min(1, ts * 2500) * Math.exp(-90 * ts) : 0
    const sola = chiado(excita) * 1.6 + corpo(excita) * 2.2
    // Rangido = stick-slip: pulsos irregulares, cada um uma senoide amortecida.
    const tr = t - 0.05
    let rangido = 0
    if (tr > 0 && tr < 0.07) {
      faseRangido += (taxaRangido * (0.7 + Math.random() * 0.6)) / sr
      if (faseRangido >= 1) { faseRangido -= 1; desdePulso = 0 }
      rangido = Math.sin(2 * Math.PI * fRangido * desdePulso) * Math.exp(-desdePulso * 500) * Math.sin((Math.PI * tr) / 0.07)
    }
    desdePulso += 1 / sr
    d[i] = (calcanhar + sola * 1.1 + rangido * 0.12) * Math.min(1, (dur - t) / 0.015)
  }
}

/** Grunhido "uhh": pulso glotal caindo de pitch por formantes de u/ô, depois saturado. */
function sintetizaDor(d: Float32Array, sr: number) {
  const dur = d.length / sr
  const f0i = 112 + Math.random() * 18
  const f0f = f0i * (0.6 + Math.random() * 0.1)
  const f1 = ressonador(360 + Math.random() * 70, 90, sr)
  const f2 = ressonador(740 + Math.random() * 120, 110, sr)
  const f3 = ressonador(2400, 200, sr)
  let fase = 0
  let pico = 0
  for (let i = 0; i < d.length; i++) {
    const t = i / sr
    const x = t / dur
    fase += (f0i * (f0f / f0i) ** x * (1 + 0.02 * ruidoBranco())) / sr
    const ciclo = Math.floor(fase)
    // Pulso alterno mais fraco (período dobrado) dá a aspereza de voz rouca.
    const fonte = (1 - 2 * (fase - ciclo)) * (ciclo % 2 ? 0.65 : 1)
    const exc = fonte + ruidoBranco() * 0.3
    const voz = f1(exc) + f2(exc) * 0.6 + f3(exc) * 0.1
    const env = Math.min(1, t / 0.012) * (x < 0.5 ? 1 : Math.max(0, 1 - (x - 0.5) / 0.5) ** 1.5)
    d[i] = voz * env
    pico = Math.max(pico, Math.abs(d[i]))
  }
  if (pico === 0) return
  const DRIVE = 2.6
  for (let i = 0; i < d.length; i++) d[i] = Math.tanh((DRIVE * d[i]) / pico) / Math.tanh(DRIVE)
}

/** Curva de waveshaper em tanh: a distorção do riff da Caçada. */
function curvaSaturacao(k: number) {
  const n = 1024
  const curva = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    curva[i] = Math.tanh(k * x) / Math.tanh(k)
  }
  return curva
}

const VARIANTES = 3
const proximaVariante = (ultima: number) => (ultima + 1 + Math.floor(Math.random() * (VARIANTES - 1))) % VARIANTES

/** Tiro da Caçada por arma: sintetizado uma vez, guardado em buffer (sem arquivo de áudio). */
export type ArmaSom = 'soco' | 'pulso' | 'dispersor' | 'metralhadora' | 'escada'
export const DURACAO_TIRO: Record<ArmaSom, number> = { soco: 0.14, pulso: 0.18, dispersor: 0.42, metralhadora: 0.08, escada: 0.34 }

export function sintetizarTiro(arma: ArmaSom, d: Float32Array, sr: number): void {
  const n = d.length
  let fase = 0
  let suave = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const x = i / n
    const r = ruidoBranco()
    if (arma === 'soco') {
      // Baque grave com um sopro curto no ataque.
      d[i] = Math.sin(2 * Math.PI * 85 * t) * Math.exp(-t * 32) + r * 0.35 * Math.exp(-t * 90)
    } else if (arma === 'pulso') {
      // Laser: varredura de agudo para grave, com zumbido quadrado.
      fase += (1500 * (300 / 1500) ** x) / sr
      d[i] = (Math.sign(Math.sin(2 * Math.PI * fase)) * 0.6 + Math.sin(2 * Math.PI * fase * 2) * 0.4) * Math.exp(-t * 14) + r * 0.1 * Math.exp(-t * 60)
    } else if (arma === 'dispersor') {
      // Escopeta: estouro de ruído abafado e estrondo grave longo.
      suave += (r - suave) * 0.35
      d[i] = suave * 1.4 * Math.exp(-t * 9) + Math.sin(2 * Math.PI * 55 * t) * 0.9 * Math.exp(-t * 7) + r * 0.6 * Math.exp(-t * 70)
    } else if (arma === 'escada') {
      // Lança-escadas: "tunc" de madeira oco e um sopro que vai embora com a escada.
      fase += (210 * Math.exp(-t * 30) + 95) / sr
      suave += (r - suave) * (0.08 + 0.3 * x)
      const sopro = Math.min(1, t / 0.03) * Math.exp(-((x - 0.45) ** 2) / 0.06)
      d[i] = Math.sin(2 * Math.PI * fase) * Math.exp(-t * 26) + r * 0.4 * Math.exp(-t * 120) + suave * 1.6 * sopro
    } else {
      // Metralhadora: estalo seco e curto.
      d[i] = r * Math.exp(-t * 55) + Math.sin(2 * Math.PI * 170 * t) * 0.5 * Math.exp(-t * 45)
    }
  }
}

export const DURACAO_ARRANCA_OLHO = 0.45

/** Arranca-olho: rasgo molhado (ruído filtrado com gorgolejo) e um "plop" grave que cai de altura. */
export function sintetizarArrancaOlho(d: Float32Array, sr: number): void {
  let suave = 0
  let fase = 0
  for (let i = 0; i < d.length; i++) {
    const t = i / sr
    const r = ruidoBranco()
    suave += (r - suave) * 0.22
    // Gorgolejo: o ruído abre e fecha em ~38 Hz.
    const gorgolejo = 0.55 + 0.45 * Math.sin(2 * Math.PI * 38 * t)
    const rasgo = suave * 1.6 * gorgolejo * Math.exp(-t * 9)
    const tPop = t - 0.09
    let pop = 0
    if (tPop > 0) {
      fase += (320 * Math.exp(-tPop * 18) + 70) / sr
      pop = Math.sin(2 * Math.PI * fase) * Math.exp(-tPop * 14) * Math.min(1, tPop / 0.004)
    }
    d[i] = rasgo + pop * 1.2 + r * 0.25 * Math.exp(-t * 80)
  }
}

export function createSfx() {
  let ac: AudioContext | null = null
  let musicNode: GainNode | null = null
  let stopMusicFn: (() => void) | null = null
  let musicaPausada = false
  let soundMode: 'mute' | 'sfx' | 'all' = 'all'

  const ensure = () => {
    if (!ac) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return null
      ac = new Ctx()
    }
    if (ac.state === 'suspended') void ac.resume()
    return ac
  }
  let lastToneAt = 0
  const tone = (freq: number, dur: number, type: OscillatorType = 'square', vol = 0.035) => {
    if (soundMode === 'mute') return
    // Cada beep cria oscilador+gain; em cadência alta (rajada + drones) o churn
    // de nós de áudio pesa — no máximo 1 beep a cada 25ms.
    const nowMs = performance.now()
    if (nowMs - lastToneAt < 25) return
    lastToneAt = nowMs
    try {
      const ctx = ensure()
      if (!ctx) return
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.value = freq
      g.gain.value = vol
      o.connect(g)
      g.connect(ctx.destination)
      const t0 = ctx.currentTime
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur)
      o.start(t0)
      o.stop(t0 + dur)
    } catch { /* ignore */ }
  }
  const passoBuffers: Array<Array<AudioBuffer | undefined>> = [[], []]
  const dorBuffers: Array<AudioBuffer | undefined> = []
  let pe: 0 | 1 = 0
  const ultimoPasso = [0, 0]
  let ultimaDor = 0
  const grava = (ctx: AudioContext, duracao: number, sintetiza: (d: Float32Array, sr: number) => void, pico: number) => {
    const buffer = ctx.createBuffer(1, Math.ceil(duracao * ctx.sampleRate), ctx.sampleRate)
    const dados = buffer.getChannelData(0)
    sintetiza(dados, ctx.sampleRate)
    let max = 0
    for (let i = 0; i < dados.length; i++) max = Math.max(max, Math.abs(dados[i]))
    if (max > 0) for (let i = 0; i < dados.length; i++) dados[i] *= pico / max
    return buffer
  }
  const tocarEfeito = (ctx: AudioContext, buffer: AudioBuffer, velocidade: number, ganho = 1) => {
    const fonte = ctx.createBufferSource()
    fonte.buffer = buffer
    fonte.playbackRate.value = velocidade
    if (ganho === 1) {
      fonte.connect(ctx.destination)
    } else {
      const g = ctx.createGain()
      g.gain.value = ganho
      fonte.connect(g)
      g.connect(ctx.destination)
    }
    fonte.start()
  }
  const tiroBuffers: Partial<Record<ArmaSom, AudioBuffer>> = {}
  const tiro = (arma: ArmaSom) => {
    if (soundMode === 'mute') return
    try {
      const ctx = ensure()
      if (!ctx) return
      tiroBuffers[arma] ??= grava(ctx, DURACAO_TIRO[arma], (d, sr) => sintetizarTiro(arma, d, sr), arma === 'dispersor' ? 0.5 : 0.35)
      // Leve variação de altura: rajada não soa como o mesmo clique repetido.
      tocarEfeito(ctx, tiroBuffers[arma]!, 0.94 + Math.random() * 0.12)
    } catch { /* ignore */ }
  }
  const passo = () => {
    if (soundMode === 'mute') return
    try {
      const ctx = ensure()
      if (!ctx) return
      pe = pe ? 0 : 1
      const v = proximaVariante(ultimoPasso[pe])
      ultimoPasso[pe] = v
      const doPe = pe
      const buffer = passoBuffers[pe][v] ??= grava(ctx, 0.14, (d, sr) => sintetizaPasso(d, sr, doPe), 0.3)
      tocarEfeito(ctx, buffer, 0.94 + Math.random() * 0.12, 0.75 + Math.random() * 0.25)
    } catch { /* áudio indisponível */ }
  }
  const dor = () => {
    if (soundMode === 'mute') return
    try {
      const ctx = ensure()
      if (!ctx) return
      ultimaDor = proximaVariante(ultimaDor)
      const buffer = dorBuffers[ultimaDor] ??= grava(ctx, 0.3, sintetizaDor, 0.4)
      tocarEfeito(ctx, buffer, 0.96 + Math.random() * 0.08)
    } catch { /* áudio indisponível */ }
  }

  let olhoBuffer: AudioBuffer | undefined
  const arrancaOlho = () => {
    if (soundMode === 'mute') return
    try {
      const ctx = ensure()
      if (!ctx) return
      olhoBuffer ??= grava(ctx, DURACAO_ARRANCA_OLHO, sintetizarArrancaOlho, 0.6)
      tocarEfeito(ctx, olhoBuffer, 0.95 + Math.random() * 0.1)
    } catch { /* áudio indisponível */ }
  }

  let volumeMusica = 0.6
  let cacada: { bus: GainNode; parar: () => void } | null = null
  let cacadaPausada = false
  const ganhoCacada = () => (soundMode === 'all' && !cacadaPausada ? volumeMusica : 0)
  const aplicaGanhoCacada = () => {
    if (cacada && ac) cacada.bus.gain.setTargetAtTime(ganhoCacada(), ac.currentTime, 0.015)
  }
  const pararCacada = () => {
    cacada?.parar()
    cacada = null
    cacadaPausada = false
  }
  const tocarCacada = () => {
    if (cacada) return
    const ctx = ensure()
    if (!ctx) return
    try {
      // Nós fixos montados uma vez; por passo só nascem osciladores e ganhos curtos.
      const bus = ctx.createGain()
      bus.gain.value = ganhoCacada()
      bus.connect(ctx.destination)
      const guitarra = ctx.createGain()
      guitarra.gain.value = 0.6
      const distorcao = ctx.createWaveShaper()
      distorcao.curve = curvaSaturacao(4)
      distorcao.oversample = '2x'
      const tom = ctx.createBiquadFilter()
      tom.type = 'lowpass'
      tom.frequency.value = 2200
      tom.Q.value = 0.7
      const saidaGuitarra = ctx.createGain()
      saidaGuitarra.gain.value = 0.22
      guitarra.connect(distorcao)
      distorcao.connect(tom)
      tom.connect(saidaGuitarra)
      saidaGuitarra.connect(bus)
      const graves = ctx.createBiquadFilter()
      graves.type = 'lowpass'
      graves.frequency.value = 320
      graves.connect(bus)
      const esteira = ctx.createBiquadFilter()
      esteira.type = 'highpass'
      esteira.frequency.value = 1100
      esteira.connect(bus)
      const ruido = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.15), ctx.sampleRate)
      const dadosRuido = ruido.getChannelData(0)
      for (let i = 0; i < dadosRuido.length; i++) dadosRuido[i] = ruidoBranco()

      const osc = (tipo: OscillatorType, freq: number, destino: AudioNode, t: number, fim: number) => {
        const o = ctx.createOscillator()
        o.type = tipo
        o.frequency.setValueAtTime(freq, t)
        o.connect(destino)
        o.start(t)
        o.stop(fim)
        return o
      }
      const tocarPasso = (indice: number, t: number) => {
        const p = passoCacada(indice)
        if (p.riff) {
          const dur = p.riff.abafado ? 0.07 : p.riff.passos * DURACAO_PASSO_CACADA * 0.92
          const vol = p.riff.abafado ? 0.35 : 0.5
          const g = ctx.createGain()
          g.gain.setValueAtTime(vol, t)
          g.gain.exponentialRampToValueAtTime(p.riff.abafado ? 0.0001 : vol * 0.4, t + dur)
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03)
          g.connect(guitarra)
          // Power chord: tônica + quinta.
          osc('sawtooth', p.riff.freq, g, t, t + dur + 0.04)
          osc('square', p.riff.freq * 1.5, g, t, t + dur + 0.04)
        }
        if (p.baixo) {
          const dur = p.baixo.passos * DURACAO_PASSO_CACADA * 0.85
          const g = ctx.createGain()
          g.gain.setValueAtTime(0.16, t)
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
          g.connect(graves)
          osc('square', p.baixo.freq, g, t, t + dur + 0.02)
        }
        if (p.bumbo) {
          const g = ctx.createGain()
          g.gain.setValueAtTime(0.55, t)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
          g.connect(bus)
          const o = osc('sine', 110, g, t, t + 0.15)
          o.frequency.exponentialRampToValueAtTime(42, t + 0.1)
        }
        if (p.caixa) {
          const src = ctx.createBufferSource()
          const g = ctx.createGain()
          src.buffer = ruido
          g.gain.setValueAtTime(0.3, t)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
          src.connect(g)
          g.connect(esteira)
          src.start(t)
          src.stop(t + 0.13)
        }
      }

      let agenda: EstadoAgenda = { proximoEm: ctx.currentTime + 0.05, passo: 0 }
      // Ganho 0 (mute, sfx, volume 0 ou pausa) não agenda; ao voltar, ressincroniza.
      const timer = setInterval(() => {
        if (ctx.state === 'suspended' || ganhoCacada() === 0) return
        const r = passosDevidos(agenda, ctx.currentTime, DURACAO_PASSO_CACADA)
        agenda = r.estado
        for (const a of r.agendar) tocarPasso(a.passo, a.em)
      }, 25)

      cacada = {
        bus,
        parar: () => {
          clearInterval(timer)
          try { bus.disconnect() } catch { /* contexto já fechado */ }
        },
      }
    } catch { /* áudio indisponível */ }
  }

  return {
    passo,
    dor,
    musicaCacada: {
      tocar: tocarCacada,
      parar: pararCacada,
      pausar: () => { cacadaPausada = true; aplicaGanhoCacada() },
      retomar: () => { cacadaPausada = false; aplicaGanhoCacada() },
    },
    /** Volume da música da Caçada, 0..1 (0 = muda). NaN é ignorado. */
    setVolumeMusica: (v: number) => {
      if (Number.isNaN(v)) return
      volumeMusica = Math.min(1, Math.max(0, v))
      aplicaGanhoCacada()
    },
    getVolumeMusica: () => volumeMusica,
    tiro,
    arrancaOlho,
    start: () => tone(440, 0.06),
    skull: () => { tone(660, 0.05); tone(880, 0.07) },
    hit: () => tone(120, 0.12, 'sawtooth', 0.04),
    near: () => tone(520, 0.04, 'triangle', 0.025),
    over: () => { tone(200, 0.1, 'sawtooth'); tone(100, 0.18, 'sawtooth') },
    stage: () => tone(740, 0.08, 'square', 0.03),
    life: () => {
      if (soundMode === 'mute') return
      try {
        const ctx = ensure(); if (!ctx) return
        const notes = [523, 659, 784, 1047]
        notes.forEach((freq, i) => {
          const o = ctx.createOscillator()
          const g = ctx.createGain()
          o.type = 'square'
          o.frequency.value = freq
          g.gain.value = 0.04
          o.connect(g)
          g.connect(ctx.destination)
          const t0 = ctx.currentTime + i * 0.07
          g.gain.setValueAtTime(0.04, t0)
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1)
          o.start(t0)
          o.stop(t0 + 0.12)
        })
      } catch { /* ignore */ }
    },
    laugh: () => {
      if (soundMode === 'mute') return
      try {
        const ctx = ensure(); if (!ctx) return
        const pulses = [
          { freq: 380, t: 0.00 },
          { freq: 340, t: 0.18 },
          { freq: 300, t: 0.36 },
          { freq: 380, t: 0.60 },
          { freq: 340, t: 0.78 },
          { freq: 300, t: 0.96 },
        ]
        pulses.forEach(({ freq, t }) => {
          const o = ctx.createOscillator()
          const g = ctx.createGain()
          o.type = 'sawtooth'
          o.frequency.value = freq
          g.gain.setValueAtTime(0.06, ctx.currentTime + t)
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.14)
          o.connect(g)
          g.connect(ctx.destination)
          o.start(ctx.currentTime + t)
          o.stop(ctx.currentTime + t + 0.16)
        })
      } catch { /* ignore */ }
    },
    setModes: (mode: 'mute' | 'sfx' | 'all') => {
      soundMode = mode
      aplicaGanhoCacada()
      if (musicNode) {
        musicNode.gain.value = (mode === 'all' && !musicaPausada) ? 1 : 0
      }
    },
    playMusic: () => {
      const ctx = ensure()
      if (!ctx) return
      if (stopMusicFn) return

      musicNode = ctx.createGain()
      musicNode.gain.value = (soundMode === 'all') ? 1 : 0
      musicNode.connect(ctx.destination)

      // 150 ms por passo, mas quem dita é o relógio do áudio — ver arcadeScheduler.
      const DURACAO_PASSO = 0.15
      let agenda: EstadoAgenda = { proximoEm: ctx.currentTime + 0.05, passo: 0 }

      // Ruído curto reaproveitado pelo hi-hat: gerar por passo custaria caro.
      const ruido = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate)
      const dados = ruido.getChannelData(0)
      for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1

      const nota = (freq: number, tipo: OscillatorType, vol: number, dur: number, t: number) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = tipo
        osc.frequency.setValueAtTime(freq, t)
        g.gain.setValueAtTime(vol, t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        osc.connect(g)
        g.connect(musicNode!)
        osc.start(t)
        osc.stop(t + dur + 0.02)
      }

      const tocarPasso = (indice: number, t: number) => {
        const passo = indice % 32

        const bFreq = bass[passo]
        if (bFreq) nota(bFreq, 'triangle', 0.05, 0.22, t)

        const mFreq = melody[passo]
        if (mFreq) nota(mFreq, 'square', 0.035, 0.16, t)

        // Bumbo: seno que despenca — o corpo grave do chiptune.
        if (kick[passo]) {
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(120, t)
          osc.frequency.exponentialRampToValueAtTime(40, t + 0.12)
          g.gain.setValueAtTime(0.09, t)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14)
          osc.connect(g)
          g.connect(musicNode!)
          osc.start(t)
          osc.stop(t + 0.16)
        }

        if (hat[passo]) {
          const src = ctx.createBufferSource()
          const g = ctx.createGain()
          const hp = ctx.createBiquadFilter()
          src.buffer = ruido
          hp.type = 'highpass'
          hp.frequency.value = 7000
          g.gain.setValueAtTime(0.02, t)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04)
          src.connect(hp)
          hp.connect(g)
          g.connect(musicNode!)
          src.start(t)
          src.stop(t + 0.05)
        }
      }

      // Acorda a cada 25 ms e agenda o que cai na janela à frente. Pausado ou
      // sem música no modo, não agenda nada — e ao voltar ressincroniza sozinho.
      const timer = setInterval(() => {
        if (ctx.state === 'suspended' || musicaPausada || soundMode !== 'all') return
        const r = passosDevidos(agenda, ctx.currentTime, DURACAO_PASSO)
        agenda = r.estado
        for (const a of r.agendar) tocarPasso(a.passo, a.em)
      }, 25)

      stopMusicFn = () => {
        clearInterval(timer)
        try {
          musicNode?.disconnect()
        } catch { /* nó já desconectado ao fechar o contexto */ }
        musicNode = null
        stopMusicFn = null
      }
    },
    stopMusic: () => {
      if (stopMusicFn) stopMusicFn()
    },
    /** Pausa junto com o jogo: silencia e para de agendar; retomar ressincroniza. */
    pauseMusic: () => {
      musicaPausada = true
      if (musicNode && ac) musicNode.gain.setTargetAtTime(0, ac.currentTime, 0.03)
    },
    resumeMusic: () => {
      musicaPausada = false
      if (musicNode && ac && soundMode === 'all') musicNode.gain.setTargetAtTime(1, ac.currentTime, 0.03)
    },
    /** Contexto compartilhado com as vozes dos inimigos (nasce no primeiro gesto). */
    contexto: () => ensure(),
    mudo: () => soundMode === 'mute',
    dispose: () => {
      if (stopMusicFn) stopMusicFn()
      pararCacada()
      void ac?.close(); ac = null
      passoBuffers[0] = []
      passoBuffers[1] = []
      dorBuffers.length = 0
      olhoBuffer = undefined
    },
  }
}

export type ArcadeSfx = ReturnType<typeof createSfx>
