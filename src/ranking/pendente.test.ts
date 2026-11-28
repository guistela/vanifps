import { describe, expect, it } from 'vitest'
import { CHAVE_PENDENTE, gravarPendente, lerPendente, limparPendenteSeSalvo, mesclarPendente, type Pendente } from './pendente'

function memoria(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) }, m }
}
const p = (pontos: number, extra: Partial<Pendente> = {}): Pendente => ({ pontos, andar: 3, onda: 2, dificuldade: 'normal', em: 1000, ...extra })

describe('pontuação pendente', () => {
  it('lê o que foi gravado', () => {
    const s = memoria()
    gravarPendente(p(800_000), s)
    expect(lerPendente(s)).toEqual(p(800_000))
  })
  it('sem nada, lixo ou formato errado: null', () => {
    expect(lerPendente(memoria())).toBeNull()
    expect(lerPendente(memoria({ [CHAVE_PENDENTE]: '{oi' }))).toBeNull()
    expect(lerPendente(memoria({ [CHAVE_PENDENTE]: JSON.stringify({ pontos: 'x' }) }))).toBeNull()
    expect(lerPendente(memoria({ [CHAVE_PENDENTE]: JSON.stringify({ ...p(10), dificuldade: 'insano' }) }))).toBeNull()
  })
  it('pontos zero não ficam pendentes', () => {
    const s = memoria()
    gravarPendente(p(0), s)
    expect(lerPendente(s)).toBeNull()
  })
  it('mesclar guarda a maior', () => {
    expect(mesclarPendente(null, p(10))).toEqual(p(10))
    expect(mesclarPendente(p(500), p(10))).toEqual(p(500))
    expect(mesclarPendente(p(10), p(500, { andar: 7 }))).toEqual(p(500, { andar: 7 }))
  })
  it('gravar uma partida pior não apaga a melhor', () => {
    const s = memoria()
    gravarPendente(p(800_000), s)
    gravarPendente(p(1_000), s)
    expect(lerPendente(s)?.pontos).toBe(800_000)
  })
  it('salvar no ranking limpa só se cobriu a pendente', () => {
    const s = memoria()
    gravarPendente(p(800_000), s)
    limparPendenteSeSalvo(1_000, s)
    expect(lerPendente(s)?.pontos).toBe(800_000)
    limparPendenteSeSalvo(800_000, s)
    expect(lerPendente(s)).toBeNull()
  })
  it('storage que lança erro não quebra', () => {
    const ruim = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => { throw new Error('x') } }
    expect(lerPendente(ruim)).toBeNull()
    expect(() => gravarPendente(p(5), ruim)).not.toThrow()
    expect(() => limparPendenteSeSalvo(5, ruim)).not.toThrow()
  })
})
