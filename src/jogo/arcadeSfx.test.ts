import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createSfx, DURACAO_ARRANCA_OLHO, DURACAO_TIRO, sintetizarArrancaOlho, sintetizarTiro } from './arcadeSfx'
import { FRASE_CACADA, PASSOS_POR_COMPASSO, passoCacada, DURACAO_PASSO_CACADA } from './cacadaMusica'

/** AudioContext de mentira: conta nós criados e avança o relógio com os timers falsos. */
function fakeAudio() {
  const criados = { osc: 0, fontes: 0, alvos: [] as number[] }
  const inicio = Date.now()
  const param = () => ({ value: 1, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {}, setTargetAtTime: (v: number) => { criados.alvos.push(v) } })
  const no = () => ({ connect: () => {}, disconnect: () => {}, start: () => {}, stop: () => {}, type: '', buffer: null, curve: null, oversample: 'none', frequency: param(), Q: param(), playbackRate: param(), gain: param() })
  class Ctx {
    state = 'running'
    sampleRate = 44100
    destination = {}
    get currentTime() { return (Date.now() - inicio) / 1000 }
    resume() { return Promise.resolve() }
    close() { this.state = 'closed'; return Promise.resolve() }
    createOscillator() { criados.osc++; return no() }
    createGain() { return no() }
    createBufferSource() { criados.fontes++; return no() }
    createBiquadFilter() { return no() }
    createWaveShaper() { return no() }
    createBuffer() { return { getChannelData: () => new Float32Array(10) } }
  }
  return { Ctx, criados }
}

describe('createSfx · trilha', () => {
  let criados: { osc: number; fontes: number; alvos: number[] }
  beforeEach(() => {
    vi.useFakeTimers()
    const f = fakeAudio()
    criados = f.criados
    ;(globalThis as { window?: unknown }).window = { AudioContext: f.Ctx }
  })
  afterEach(() => { vi.useRealTimers() })

  it('toca enquanto ligada e para de agendar depois de stopMusic', () => {
    const sfx = createSfx()
    sfx.playMusic()
    vi.advanceTimersByTime(1000)
    const tocados = criados.osc
    expect(tocados).toBeGreaterThan(0)
    sfx.stopMusic()
    vi.advanceTimersByTime(1000)
    expect(criados.osc).toBe(tocados)
  })

  it('dispose mata a trilha mesmo sem stopMusic antes', () => {
    const sfx = createSfx()
    sfx.playMusic()
    vi.advanceTimersByTime(500)
    sfx.dispose()
    const tocados = criados.osc
    vi.advanceTimersByTime(1000)
    expect(criados.osc).toBe(tocados)
  })

  it('pausa silencia o agendamento e retomar volta a tocar', () => {
    const sfx = createSfx()
    sfx.playMusic()
    vi.advanceTimersByTime(300)
    sfx.pauseMusic()
    const antes = criados.osc
    vi.advanceTimersByTime(1000)
    expect(criados.osc).toBe(antes)
    sfx.resumeMusic()
    vi.advanceTimersByTime(600)
    expect(criados.osc).toBeGreaterThan(antes)
  })

  it('playMusic duas vezes não empilha duas trilhas', () => {
    const sfx = createSfx()
    sfx.playMusic()
    vi.advanceTimersByTime(1000)
    const uma = criados.osc
    sfx.stopMusic()
    const sfx2 = createSfx()
    sfx2.playMusic()
    sfx2.playMusic()
    vi.advanceTimersByTime(1000)
    // chamar duas vezes tocou o mesmo tanto que uma trilha só (±1 passo de borda)
    expect(Math.abs((criados.osc - uma) - uma)).toBeLessThanOrEqual(2)
  })
})

describe('createSfx · música da Caçada', () => {
  let criados: { osc: number; fontes: number; alvos: number[] }
  beforeEach(() => {
    vi.useFakeTimers()
    const f = fakeAudio()
    criados = f.criados
    ;(globalThis as { window?: unknown }).window = { AudioContext: f.Ctx }
  })
  afterEach(() => { vi.useRealTimers() })

  it('setVolumeMusica clampa em 0..1 e getVolumeMusica devolve o valor', () => {
    const sfx = createSfx()
    sfx.setVolumeMusica(0.3)
    expect(sfx.getVolumeMusica()).toBe(0.3)
    sfx.setVolumeMusica(1.7)
    expect(sfx.getVolumeMusica()).toBe(1)
    sfx.setVolumeMusica(-2)
    expect(sfx.getVolumeMusica()).toBe(0)
    sfx.setVolumeMusica(Number.NaN)
    expect(sfx.getVolumeMusica()).toBe(0)
  })

  it('tocar agenda e parar para de agendar', () => {
    const sfx = createSfx()
    sfx.musicaCacada.tocar()
    vi.advanceTimersByTime(1000)
    const tocados = criados.osc
    expect(tocados).toBeGreaterThan(0)
    sfx.musicaCacada.parar()
    vi.advanceTimersByTime(1000)
    expect(criados.osc).toBe(tocados)
  })

  it('modo mute, modo sfx e volume 0 não agendam nada', () => {
    for (const preparo of [
      (s: ReturnType<typeof createSfx>) => s.setModes('mute'),
      (s: ReturnType<typeof createSfx>) => s.setModes('sfx'),
      (s: ReturnType<typeof createSfx>) => s.setVolumeMusica(0),
    ]) {
      const sfx = createSfx()
      preparo(sfx)
      const antes = criados.osc
      sfx.musicaCacada.tocar()
      vi.advanceTimersByTime(1000)
      expect(criados.osc).toBe(antes)
      sfx.dispose()
    }
  })

  it('pausar para de agendar e retomar volta', () => {
    const sfx = createSfx()
    sfx.musicaCacada.tocar()
    vi.advanceTimersByTime(300)
    sfx.musicaCacada.pausar()
    const antes = criados.osc
    vi.advanceTimersByTime(1000)
    expect(criados.osc).toBe(antes)
    sfx.musicaCacada.retomar()
    vi.advanceTimersByTime(600)
    expect(criados.osc).toBeGreaterThan(antes)
  })

  it('mudar o volume tocando aplica rampa no ganho da música', () => {
    const sfx = createSfx()
    sfx.musicaCacada.tocar()
    criados.alvos.length = 0
    sfx.setVolumeMusica(0.25)
    expect(criados.alvos).toContain(0.25)
  })

  it('tocar duas vezes não empilha e dispose mata a música', () => {
    const a = createSfx()
    a.musicaCacada.tocar()
    vi.advanceTimersByTime(1000)
    const uma = criados.osc
    a.dispose()
    vi.advanceTimersByTime(1000)
    expect(criados.osc).toBe(uma)
    const b = createSfx()
    b.musicaCacada.tocar()
    b.musicaCacada.tocar()
    vi.advanceTimersByTime(1000)
    expect(Math.abs((criados.osc - uma) - uma)).toBeLessThanOrEqual(4)
  })

  it('é independente da trilha do arcade', () => {
    const sfx = createSfx()
    sfx.musicaCacada.tocar()
    sfx.playMusic()
    sfx.stopMusic()
    vi.advanceTimersByTime(300)
    const antes = criados.osc
    vi.advanceTimersByTime(600)
    expect(criados.osc).toBeGreaterThan(antes)
  })
})

describe('createSfx · passo e dor', () => {
  let criados: { osc: number; fontes: number; alvos: number[] }
  beforeEach(() => {
    const f = fakeAudio()
    criados = f.criados
    ;(globalThis as { window?: unknown }).window = { AudioContext: f.Ctx }
  })

  it('tocam uma fonte por chamada e silenciam no mute', () => {
    const sfx = createSfx()
    sfx.passo(); sfx.passo(); sfx.dor()
    expect(criados.fontes).toBe(3)
    sfx.setModes('mute')
    sfx.passo(); sfx.dor()
    expect(criados.fontes).toBe(3)
  })
})

describe('cacadaMusica · frase', () => {
  it('tem compassos inteiros, de 4 a 8', () => {
    expect(FRASE_CACADA.length % PASSOS_POR_COMPASSO).toBe(0)
    const compassos = FRASE_CACADA.length / PASSOS_POR_COMPASSO
    expect(compassos).toBeGreaterThanOrEqual(4)
    expect(compassos).toBeLessThanOrEqual(8)
  })

  it('anda entre 130 e 150 BPM em semicolcheias', () => {
    const bpm = 60 / (DURACAO_PASSO_CACADA * 4)
    expect(bpm).toBeGreaterThanOrEqual(130)
    expect(bpm).toBeLessThanOrEqual(150)
  })

  it('loopa sem emenda: o passo N e o N + tamanho são iguais', () => {
    for (let i = 0; i < FRASE_CACADA.length; i++) {
      expect(passoCacada(i + FRASE_CACADA.length)).toEqual(passoCacada(i))
    }
  })

  it('bumbo abre cada compasso e a caixa cai no 2 e no 4', () => {
    for (let c = 0; c < FRASE_CACADA.length; c += PASSOS_POR_COMPASSO) {
      expect(passoCacada(c).bumbo).toBe(true)
      expect(passoCacada(c + 4).caixa).toBe(true)
      expect(passoCacada(c + 12).caixa).toBe(true)
    }
  })

  it('riff fica grave e dura no máximo até a próxima nota', () => {
    FRASE_CACADA.forEach((p, i) => {
      if (!p.riff) return
      expect(p.riff.freq).toBeGreaterThan(60)
      expect(p.riff.freq).toBeLessThan(140)
      expect(p.riff.passos).toBeGreaterThanOrEqual(1)
      for (let k = 1; k < p.riff.passos; k++) expect(passoCacada(i + k).riff).toBeNull()
    })
  })
})

describe('tiro com som por arma', () => {
  const energia = (d: Float32Array) => d.reduce((s, v) => s + v * v, 0)
  it('cada arma tem duração própria e gera som', () => {
    const duracoes = new Set(Object.values(DURACAO_TIRO))
    expect(duracoes.size).toBe(5)
    expect(DURACAO_TIRO.escada).toBeGreaterThan(DURACAO_TIRO.pulso)
    for (const arma of ['soco', 'pulso', 'dispersor', 'metralhadora', 'escada'] as const) {
      const d = new Float32Array(Math.ceil(DURACAO_TIRO[arma] * 8000))
      sintetizarTiro(arma, d, 8000)
      expect(energia(d)).toBeGreaterThan(0)
    }
  })
  it('a escopeta soa mais longa e mais cheia que a metralhadora', () => {
    const esc = new Float32Array(Math.ceil(DURACAO_TIRO.dispersor * 8000)); sintetizarTiro('dispersor', esc, 8000)
    const met = new Float32Array(Math.ceil(DURACAO_TIRO.metralhadora * 8000)); sintetizarTiro('metralhadora', met, 8000)
    expect(energia(esc)).toBeGreaterThan(energia(met))
  })
  it('tocar o tiro usa um buffer, não oscilador', () => {
    const f = fakeAudio()
    ;(globalThis as { window?: unknown }).window = { AudioContext: f.Ctx }
    const sfx = createSfx()
    sfx.tiro('dispersor')
    expect(f.criados.fontes).toBe(1)
  })
})

describe('arranca-olho', () => {
  it('sintetiza um som com corpo grave e estalo', () => {
    const d = new Float32Array(Math.ceil(DURACAO_ARRANCA_OLHO * 8000))
    sintetizarArrancaOlho(d, 8000)
    expect(d.reduce((s, v) => s + v * v, 0)).toBeGreaterThan(0)
    expect(d.every(Number.isFinite)).toBe(true)
  })
  it('toca por buffer e respeita o mudo', () => {
    const f = fakeAudio()
    ;(globalThis as { window?: unknown }).window = { AudioContext: f.Ctx }
    const sfx = createSfx()
    sfx.arrancaOlho()
    expect(f.criados.fontes).toBe(1)
    sfx.setModes('mute')
    sfx.arrancaOlho()
    expect(f.criados.fontes).toBe(1)
  })
})
