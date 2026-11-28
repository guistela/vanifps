import { describe, expect, it } from 'vitest'
import { ALTURA_DEGRAU, DEGRAUS, DURACAO_QUEDA_MS, poseDaQueda, quedaAtiva, rumoDaQueda } from './cacadaQueda'

describe('poseDaQueda', () => {
  it('t=0: em pé, bengala na mão, opaca; a escada brota e a ergue até o alto', () => {
    const p = poseDaQueda(0)
    expect(p.inclinacao).toBe(0)
    expect(p.escada).toBe(0)
    expect(p.alturaDegrau).toBe(0)
    expect(p.deslocamento).toBe(0)
    expect(p.bengala.solta).toBe(false)
    expect(p.alpha).toBe(1)
    expect(p.fase).toBe('emPe')
    const alto = poseDaQueda(250)
    expect(alto.escada).toBe(1)
    expect(alto.alturaDegrau).toBeCloseTo(DEGRAUS * ALTURA_DEGRAU)
    expect(alto.inclinacao).toBe(0)
  })

  it('tropeço: inclina para a frente e a bengala voa', () => {
    const p = poseDaQueda(450)
    expect(p.fase).toBe('tropeco')
    expect(p.inclinacao).toBeGreaterThan(0.3)
    expect(p.bengala.solta).toBe(true)
    expect(p.bengala.z).toBeGreaterThan(0)
  })

  it('no meio rola escada abaixo: mais baixa, mais à frente e girando', () => {
    const p = poseDaQueda(1000)
    expect(p.fase).toBe('rolando')
    expect(p.alturaDegrau).toBeLessThan(DEGRAUS * ALTURA_DEGRAU)
    expect(p.alturaDegrau).toBeGreaterThan(0)
    expect(p.deslocamento).toBeGreaterThan(poseDaQueda(450).deslocamento)
    expect(p.inclinacao).toBeGreaterThan(Math.PI / 2)
  })

  it('desce degrau por degrau: a altura nunca sobe ao longo da queda', () => {
    let antes = Infinity
    for (let t = 250; t <= DURACAO_QUEDA_MS; t += 20) {
      const p = poseDaQueda(t)
      expect(p.alturaDegrau).toBeLessThanOrEqual(antes + 1e-9)
      antes = p.alturaDegrau
    }
  })

  it('pula um pouco em cada degrau', () => {
    const pulos = [700, 1000, 1300].map(t => poseDaQueda(t).pulo)
    for (const p of pulos) expect(p).toBeGreaterThan(0)
  })

  it('no fim: deitada de bruços no chão, bengala no chão', () => {
    const p = poseDaQueda(1700)
    expect(p.fase).toBe('deitada')
    expect(p.alturaDegrau).toBe(0)
    expect(p.pulo).toBe(0)
    expect(Math.sin(p.inclinacao)).toBeCloseTo(1)
    expect(p.bengala.z).toBe(0)
    expect(p.alpha).toBe(1)
  })

  it('some nos últimos 0,4 s', () => {
    expect(poseDaQueda(DURACAO_QUEDA_MS - 400).alpha).toBe(1)
    expect(poseDaQueda(DURACAO_QUEDA_MS - 200).alpha).toBeCloseTo(0.5)
    expect(poseDaQueda(DURACAO_QUEDA_MS).alpha).toBe(0)
    expect(quedaAtiva(0, DURACAO_QUEDA_MS - 1)).toBe(true)
    expect(quedaAtiva(0, DURACAO_QUEDA_MS)).toBe(false)
  })
})

describe('rumoDaQueda', () => {
  const vazio = Array.from({ length: 10 }, (_, y) => Array.from({ length: 10 }, (_, x) => (x === 0 || y === 0 || x === 9 || y === 9 ? 1 : 0)))

  it('cai de lado para quem olha e um pouco para longe: a escada fica quase de perfil', () => {
    const r = rumoDaQueda({ x: 5, y: 5 }, { x: 2, y: 5 }, vazio)
    expect(Math.cos(r)).toBeGreaterThan(0)
    expect(Math.abs(Math.sin(r))).toBeGreaterThan(0.7)
  })

  it('escolhe o lado sem parede', () => {
    const mapa = vazio.map(l => [...l])
    mapa[6][5] = 1
    const r = rumoDaQueda({ x: 5.5, y: 5.5 }, { x: 2.5, y: 5.5 }, mapa)
    expect(Math.sin(r)).toBeLessThan(0)
  })
})
