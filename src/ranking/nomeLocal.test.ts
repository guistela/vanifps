import { describe, expect, it } from 'vitest'
import { CHAVE_NOME, gravarNomeLocal, lerNomeLocal } from './nomeLocal'

const memoria = (inicial: Record<string, string> = {}) => {
  const m = new Map(Object.entries(inicial))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } }
}

describe('nome guardado no aparelho', () => {
  it('sem nada: null', () => {
    expect(lerNomeLocal(memoria())).toBeNull()
  })
  it('lê limpo; nome inválido conta como sem nome', () => {
    expect(lerNomeLocal(memoria({ [CHAVE_NOME]: '  Vani  ' }))).toBe('Vani')
    expect(lerNomeLocal(memoria({ [CHAVE_NOME]: '   ' }))).toBeNull()
    expect(lerNomeLocal(memoria({ [CHAVE_NOME]: '!!!' }))).toBeNull()
  })
  it('grava limpo e devolve o nome gravado; recusa nome sem letra nem número', () => {
    const s = memoria()
    expect(gravarNomeLocal('  Vani   Caçadora ', s)).toBe('Vani Caçadora')
    expect(lerNomeLocal(s)).toBe('Vani Caçadora')
    expect(gravarNomeLocal('???', s)).toBeNull()
    expect(lerNomeLocal(s)).toBe('Vani Caçadora')
  })
  it('storage com erro não quebra', () => {
    const ruim = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
    expect(lerNomeLocal(ruim)).toBeNull()
    expect(gravarNomeLocal('Vani', ruim)).toBe('Vani')
  })
})
