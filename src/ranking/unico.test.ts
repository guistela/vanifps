import { describe, expect, it } from 'vitest'
import { melhorPorJogador, planoDeJuntar, posicaoEntre } from './unico'

const l = (id: string, nome: string, pontos: number, chave?: string) => ({ id, nome, pontos, ...(chave ? { chave } : {}) })

describe('melhorPorJogador', () => {
  it('fica uma linha por chave, a de mais pontos, do maior para o menor', () => {
    const r = melhorPorJogador([l('a', 'Gui', 100, 'gui'), l('b', 'Vani', 300, 'vani'), l('c', 'Gui', 500, 'gui'), l('d', 'Vani', 200, 'vani')])
    expect(r.map(x => x.id)).toEqual(['c', 'b'])
  })
  it('doc antigo sem chave agrupa pela chave do nome (caixa e acento não importam)', () => {
    const r = melhorPorJogador([l('a', 'José', 100), l('b', 'jose', 900, 'jose'), l('c', 'JOSE', 50)])
    expect(r.map(x => x.id)).toEqual(['b'])
  })
  it('empate fica com a primeira que aparece', () => {
    const r = melhorPorJogador([l('a', 'Gui', 100, 'gui'), l('b', 'Gui', 100, 'gui')])
    expect(r.map(x => x.id)).toEqual(['a'])
  })
  it('nome sem letra nem número não se junta com ninguém', () => {
    const r = melhorPorJogador([l('a', '!!!', 10), l('b', '???', 20)])
    expect(r.map(x => x.id)).toEqual(['b', 'a'])
  })
  it('vazio dá vazio', () => {
    expect(melhorPorJogador([])).toEqual([])
  })
})

describe('posicaoEntre', () => {
  const lista = [l('a', 'A', 900, 'a'), l('b', 'B', 800, 'b'), l('a2', 'A', 700, 'a'), l('eu', 'Eu', 600, 'eu'), l('c', 'C', 500, 'c')]
  it('1 + jogadores distintos com recorde maior, sem contar o próprio', () => {
    expect(posicaoEntre(lista, 'eu', 600, false)).toBe(3)
    expect(posicaoEntre(lista, 'a', 900, false)).toBe(1)
    expect(posicaoEntre(lista, 'c', 500, false)).toBe(4)
  })
  it('empate não passa na frente', () => {
    expect(posicaoEntre(lista, 'novo', 800, false)).toBe(2)
  })
  it('lista cheia e pontos abaixo do menor dela: não dá para saber', () => {
    expect(posicaoEntre(lista, 'novo', 100, true)).toBeNull()
    expect(posicaoEntre(lista, 'novo', 500, true)).toBe(4)
  })
  it('lista vazia: primeiro lugar', () => {
    expect(posicaoEntre([], 'eu', 10, true)).toBe(1)
  })
})

describe('planoDeJuntar', () => {
  it('grava a melhor de cada chave em ranking/{chave} e apaga as outras', () => {
    const p = planoDeJuntar([l('x1', 'Gui', 100, 'gui'), l('x2', 'Gui', 500, 'gui'), l('x3', 'Vani', 300, 'vani')])
    expect(p.gravar).toEqual([{ chave: 'gui', de: expect.objectContaining({ id: 'x2' }) }, { chave: 'vani', de: expect.objectContaining({ id: 'x3' }) }])
    expect(p.apagar.sort()).toEqual(['x1', 'x2', 'x3'])
  })
  it('se a melhor já está em ranking/{chave}, só apaga as outras', () => {
    const p = planoDeJuntar([l('gui', 'Gui', 900, 'gui'), l('x1', 'Gui', 100, 'gui')])
    expect(p.gravar).toEqual([])
    expect(p.apagar).toEqual(['x1'])
  })
  it('ranking/{chave} com menos pontos é sobrescrito, não apagado', () => {
    const p = planoDeJuntar([l('x1', 'Gui', 900), l('gui', 'Gui', 100, 'gui')])
    expect(p.gravar).toEqual([{ chave: 'gui', de: expect.objectContaining({ id: 'x1' }) }])
    expect(p.apagar).toEqual(['x1'])
  })
  it('já arrumado: nada a fazer', () => {
    expect(planoDeJuntar([l('gui', 'Gui', 900, 'gui'), l('vani', 'Vani', 100, 'vani')])).toEqual({ gravar: [], apagar: [] })
  })
  it('nome sem chave fica como está', () => {
    expect(planoDeJuntar([l('x1', '!!!', 10)])).toEqual({ gravar: [], apagar: [] })
  })
})
