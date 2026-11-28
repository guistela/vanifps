import { describe, expect, it } from 'vitest'
import { criarRankingMemoria, entradaParaSalvar } from './ranking'

const e = (nome: string, pontos: number) => ({ nome, pontos, andar: 1, onda: 1, dificuldade: 'normal' as const })

describe('entradaParaSalvar', () => {
  it('limpa o nome e arredonda os números para dentro dos limites', () => {
    expect(entradaParaSalvar({ nome: '  Vani  ', pontos: 1234.7, andar: 2, onda: 3, dificuldade: 'dificil' }))
      .toEqual({ nome: 'Vani', pontos: 1234, andar: 2, onda: 3, dificuldade: 'dificil' })
    expect(entradaParaSalvar({ nome: 'x', pontos: 99_000_000, andar: 5000, onda: 0, dificuldade: 'facil' }))
      .toEqual({ nome: 'x', pontos: 10_000_000, andar: 999, onda: 1, dificuldade: 'facil' })
  })
  it('nome vazio não salva', () => {
    expect(entradaParaSalvar(e('   ', 10))).toBeNull()
  })
})

describe('ranking em memória', () => {
  it('lista os 10 maiores, do maior para o menor', async () => {
    const r = criarRankingMemoria([])
    for (let k = 1; k <= 12; k++) await r.salvar(e(`J${k}`, k * 100))
    const top = await r.top()
    expect(top).toHaveLength(10)
    expect(top[0]).toMatchObject({ nome: 'J12', pontos: 1200 })
    expect(top[9]).toMatchObject({ nome: 'J3', pontos: 300 })
  })
  it('devolve a posição de quem salvou: 1 + quantos têm mais pontos', async () => {
    const r = criarRankingMemoria([e('A', 500), e('B', 300)])
    expect(await r.salvar(e('C', 400))).toBe(2)
    expect(await r.salvar(e('D', 300))).toBe(3)
    expect(await r.salvar(e('E', 900))).toBe(1)
  })
})
