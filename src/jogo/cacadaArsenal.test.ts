import { describe, expect, it } from 'vitest'
import { ARMAS, ORDEM_ARMAS, coletar, criarArsenal, gastar, podeUsar, proximaArma, trocar } from './cacadaArsenal'

describe('arsenal', () => {
  it('começa só com o soco, que nunca acaba', () => {
    const a = criarArsenal()
    expect(a.atual).toBe('soco')
    expect(podeUsar(a, 'soco')).toBe(true)
    expect(podeUsar(a, 'pulso')).toBe(false)
    expect(gastar(a)).toEqual(a)
  })

  it('cada arma guarda a própria munição', () => {
    let a = coletar(criarArsenal(), 'pulso')
    a = coletar(a, 'dispersor')
    expect(a.municao.pulso).toBe(ARMAS.pulso.pacote)
    expect(a.municao.dispersor).toBe(ARMAS.dispersor.pacote)
    a = trocar(a, 'pulso')
    a = gastar(a)
    expect(a.municao.pulso).toBe(ARMAS.pulso.pacote - 1)
    expect(a.municao.dispersor).toBe(ARMAS.dispersor.pacote)
  })

  it('arma nova pega na hora; munição de arma que já tem não troca a arma na mão', () => {
    let a = coletar(criarArsenal(), 'pulso')
    expect(a.atual).toBe('pulso')
    a = trocar(a, 'soco')
    a = coletar(a, 'pulso')
    expect(a.atual).toBe('soco')
  })

  it('munição tem teto', () => {
    let a = criarArsenal()
    for (let i = 0; i < 50; i++) a = coletar(a, 'pulso')
    expect(a.municao.pulso).toBe(ARMAS.pulso.max)
  })

  it('troca para o soco a qualquer hora, para poupar munição', () => {
    const a = trocar(coletar(criarArsenal(), 'metralhadora'), 'soco')
    expect(a.atual).toBe('soco')
    expect(a.municao.metralhadora).toBe(ARMAS.metralhadora.pacote)
  })

  it('não troca para arma sem munição', () => {
    const a = trocar(criarArsenal(), 'dispersor')
    expect(a.atual).toBe('soco')
  })

  it('volta ao soco quando a munição acaba', () => {
    let a = coletar(criarArsenal(), 'dispersor')
    for (let i = 0; i < ARMAS.dispersor.pacote; i++) a = gastar(a)
    expect(a.municao.dispersor).toBe(0)
    expect(a.atual).toBe('soco')
  })

  it('a próxima arma pula as sem munição e dá a volta', () => {
    let a = coletar(coletar(criarArsenal(), 'pulso'), 'metralhadora')
    a = trocar(a, 'soco')
    a = proximaArma(a, 1)
    expect(a.atual).toBe('pulso')
    a = proximaArma(a, 1)
    expect(a.atual).toBe('metralhadora')
    a = proximaArma(a, 1)
    expect(a.atual).toBe('soco')
    expect(proximaArma(a, -1).atual).toBe('metralhadora')
  })

  it('a ordem lista todas as armas, soco primeiro', () => {
    expect(ORDEM_ARMAS[0]).toBe('soco')
    expect(new Set(ORDEM_ARMAS)).toEqual(new Set(Object.keys(ARMAS)))
  })
})

describe('lança-escadas', () => {
  it('entra depois das outras armas, com tecla própria e munição de caixa', () => {
    expect(ORDEM_ARMAS.at(-1)).toBe('escada')
    expect(ORDEM_ARMAS.indexOf('escada')).toBe(4)
    expect(ARMAS.escada.sigla).toBe('ESCA')
    expect(ARMAS.escada.pacote).toBe(8)
    expect(ARMAS.escada.max).toBe(40)
    expect(criarArsenal().municao.escada).toBe(0)
    const a = coletar(criarArsenal(), 'escada')
    expect(a.atual).toBe('escada')
    expect(a.municao.escada).toBe(8)
  })
})
