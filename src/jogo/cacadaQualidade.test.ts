import { describe, expect, it } from 'vitest'
import { QUALIDADES, ajustarQualidade, escolherQualidade } from './cacadaQualidade'

describe('escolherQualidade', () => {
  it('PC 1080p em tela cheia sobe para o passo mais alto', () => {
    expect(escolherQualidade(1920, 1080, 1)).toBe(QUALIDADES[QUALIDADES.length - 1])
  })
  it('janela de 720 px de altura sobe, sem passar do teto de 720 px', () => {
    expect(escolherQualidade(1280, 720, 1)).toBe(2.5)
    expect(escolherQualidade(1280, 720, 2)).toBe(2.5)
  })
  it('tela pequena fica no mínimo 1', () => {
    expect(escolherQualidade(320, 240, 1)).toBe(1)
    expect(escolherQualidade(200, 100, 1)).toBe(1)
  })
  it('arredonda para o passo mais perto', () => {
    // 360 / 240 = 1,5
    expect(escolherQualidade(480, 360, 1)).toBe(1.5)
    // 470 / 240 ≈ 1,96
    expect(escolherQualidade(600, 470, 1)).toBe(2)
  })
  it('celular em pé usa o dpr', () => {
    // canvas de 390 x 292 css com dpr 3 = 876 px → teto 720.
    expect(escolherQualidade(390, 292, 3)).toBe(2.5)
    // dpr 1,5: 438 px → 1,825 → 2.
    expect(escolherQualidade(390, 292, 1.5)).toBe(2)
  })
  it('valores ruins caem no mínimo', () => {
    expect(escolherQualidade(0, 0, 0)).toBe(1)
    expect(escolherQualidade(NaN, NaN, NaN)).toBe(1)
  })
})

describe('ajustarQualidade', () => {
  it('quadro lento desce um passo', () => {
    expect(ajustarQualidade(2.5, 30)).toBe(2)
    expect(ajustarQualidade(1.5, 23)).toBe(1)
  })
  it('nunca desce abaixo de 1', () => {
    expect(ajustarQualidade(1, 80)).toBe(1)
  })
  it('quadro rápido mantém e nunca sobe sozinho', () => {
    expect(ajustarQualidade(2, 8)).toBe(2)
    expect(ajustarQualidade(1, 1)).toBe(1)
    expect(ajustarQualidade(2, 22)).toBe(2)
  })
})
