import { describe, expect, it } from 'vitest'
import { criarRankingMemoria, entradaParaSalvar, situacaoDoNome } from './ranking'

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
    expect(await r.salvar(e('C', 400))).toEqual({ tipo: 'salvo', posicao: 2 })
    expect(await r.salvar(e('D', 300))).toEqual({ tipo: 'salvo', posicao: 3 })
    expect(await r.salvar(e('E', 900))).toEqual({ tipo: 'salvo', posicao: 1 })
  })
})

describe('uma linha por jogador', () => {
  it('nova partida maior troca o recorde; o top mostra o jogador uma vez', async () => {
    const r = criarRankingMemoria([], { uid: 'u1' })
    await r.salvar(e('Gui', 100))
    expect(await r.salvar(e('gui', 300))).toMatchObject({ tipo: 'salvo' })
    const top = await r.top()
    expect(top).toHaveLength(1)
    expect(top[0]).toMatchObject({ pontos: 300, id: 'gui' })
  })
  it('partida menor ou igual não grava e devolve o recorde', async () => {
    const r = criarRankingMemoria([], { uid: 'u1' })
    await r.salvar(e('Gui', 300))
    expect(await r.salvar(e('Gui', 200))).toEqual({ tipo: 'recordeMantido', recorde: 300 })
    expect(await r.salvar(e('Gui', 300))).toEqual({ tipo: 'recordeMantido', recorde: 300 })
    expect(await r.top()).toEqual([expect.objectContaining({ pontos: 300 })])
  })
  it('docs antigos repetidos aparecem uma vez, com o maior', async () => {
    const r = criarRankingMemoria([e('Gui', 100), e('Vani', 200), e('gui', 500)])
    expect((await r.top()).map(l => [l.nome, l.pontos])).toEqual([['gui', 500], ['Vani', 200]])
  })
  it('a posição conta jogadores, não partidas', async () => {
    const r = criarRankingMemoria([e('A', 900), e('A', 800), e('B', 700)])
    expect(await r.salvar(e('C', 750))).toEqual({ tipo: 'salvo', posicao: 2 })
  })
})

describe('situacaoDoNome', () => {
  it('sem dono é livre; mesmo uid é meu; outro uid é de outro', () => {
    expect(situacaoDoNome(null, 'u1')).toBe('livre')
    expect(situacaoDoNome('u1', 'u1')).toBe('meu')
    expect(situacaoDoNome('u2', 'u1')).toBe('outro')
  })
  it('aparelho sem uid nunca é dono', () => {
    expect(situacaoDoNome('u1', null)).toBe('outro')
    expect(situacaoDoNome(null, null)).toBe('livre')
  })
})

describe('dono do nome no ranking em memória', () => {
  it('o primeiro que salva fica com o nome, sem olhar caixa nem acento', async () => {
    const r = criarRankingMemoria([], { uid: 'u1' })
    expect(await r.donoDoNome('José')).toBe('livre')
    expect(await r.salvar(e('José', 10))).toMatchObject({ tipo: 'salvo' })
    expect(await r.donoDoNome('jose')).toBe('meu')
    expect(await r.salvar(e('JOSE', 20))).toMatchObject({ tipo: 'salvo' })
  })
  it('nome de outro aparelho não salva', async () => {
    const r = criarRankingMemoria([e('A', 5)], { uid: 'u1', nomes: { 'galo-doido': 'u2' } })
    expect(await r.donoDoNome('Galo  Doido')).toBe('outro')
    expect(await r.salvar(e('Galo Doido', 10))).toEqual({ tipo: 'nomeComDono' })
    expect(await r.top()).toHaveLength(1)
  })
})
