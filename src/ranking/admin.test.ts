import { describe, expect, it } from 'vitest'
import { validarNovaPontuacao, validarEdicao } from './admin'
import { criarRankingMemoria } from './ranking'

const e = (nome: string, pontos: number) => ({ nome, pontos, andar: 1, onda: 1, dificuldade: 'normal' as const })

describe('validarEdicao', () => {
  it('limpa o nome e aceita inteiro dentro do teto', () => {
    expect(validarEdicao('  Vani  ', '1200')).toEqual({ ok: true, nome: 'Vani', pontos: 1200 })
    expect(validarEdicao('x', '0')).toEqual({ ok: true, nome: 'x', pontos: 0 })
    expect(validarEdicao('x', '10000000')).toEqual({ ok: true, nome: 'x', pontos: 10_000_000 })
    expect(validarEdicao('x', '1.250.000')).toEqual({ ok: true, nome: 'x', pontos: 1_250_000 })
  })
  it('recusa nome vazio e pontos fora do teto ou quebrados', () => {
    expect(validarEdicao('   ', '10').ok).toBe(false)
    expect(validarEdicao('x', '').ok).toBe(false)
    expect(validarEdicao('x', '-1').ok).toBe(false)
    expect(validarEdicao('x', '10000001').ok).toBe(false)
    expect(validarEdicao('x', '1,5').ok).toBe(false)
    expect(validarEdicao('x', 'abc').ok).toBe(false)
  })
})

describe('validarNovaPontuacao', () => {
  it('aceita e limpa', () => {
    expect(validarNovaPontuacao({ nome: ' Vani ', pontos: '800.000', andar: '5', onda: '3', dificuldade: 'dificil' }))
      .toEqual({ ok: true, entrada: { nome: 'Vani', pontos: 800_000, andar: 5, onda: 3, dificuldade: 'dificil' } })
  })
  it('recusa campos fora dos tetos da regra', () => {
    const base = { nome: 'Vani', pontos: '10', andar: '1', onda: '1', dificuldade: 'normal' }
    expect(validarNovaPontuacao({ ...base, nome: '  ' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, nome: '!!!' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, pontos: '10000001' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, andar: '0' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, andar: '1000' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, onda: '100' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, onda: '1,5' }).ok).toBe(false)
    expect(validarNovaPontuacao({ ...base, dificuldade: 'insano' }).ok).toBe(false)
  })
})

describe('admin do ranking em memória', () => {
  it('adicionar põe a linha no ranking sem reservar o nome', async () => {
    const r = criarRankingMemoria([e('A', 500)])
    await r.admin.adicionar(e('Vani', 800_000))
    expect((await r.top())[0]).toMatchObject({ nome: 'Vani', pontos: 800_000 })
    expect(await r.donoDoNome('Vani')).toBe('livre')
  })
  it('adicionar com o nome já no ranking fica com o maior', async () => {
    const r = criarRankingMemoria([], { uid: 'u1' })
    await r.salvar(e('Vani', 500))
    expect(await r.admin.adicionar(e('Vani', 100))).toBe(false)
    expect(await r.admin.adicionar(e('vani', 900))).toBe(true)
    expect((await r.top()).map(l => l.pontos)).toEqual([900])
    expect(await r.salvar(e('Vani', 1000))).toMatchObject({ tipo: 'salvo' })
  })
  it('juntar duplicados deixa uma linha por jogador, em ranking/{chave}', async () => {
    const r = criarRankingMemoria([e('Gui', 100), e('Gui', 500), e('Vani', 300)])
    const progresso: number[] = []
    await r.admin.juntarDuplicados(feitos => progresso.push(feitos))
    const { linhas } = await r.admin.listar()
    expect(linhas.map(l => [l.id, l.pontos])).toEqual([['gui', 500], ['vani', 300]])
    expect(progresso.length).toBeGreaterThan(0)
  })
  it('lista tudo do maior para o menor, além do top 10', async () => {
    const r = criarRankingMemoria([])
    for (let k = 1; k <= 12; k++) await r.salvar(e(`J${k}`, k * 100))
    const { linhas, mais } = await r.admin.listar()
    expect(linhas).toHaveLength(12)
    expect(linhas[0]).toMatchObject({ nome: 'J12', pontos: 1200 })
    expect(mais).toBe(false)
  })
  it('edita nome e pontos, e o top reflete', async () => {
    const r = criarRankingMemoria([e('A', 500), e('B', 300)])
    const [, b] = (await r.admin.listar()).linhas
    await r.admin.editar(b!.id, { nome: 'B2', pontos: 900 })
    expect((await r.top())[0]).toMatchObject({ nome: 'B2', pontos: 900 })
  })
  it('apaga uma linha', async () => {
    const r = criarRankingMemoria([e('A', 500), e('B', 300)])
    const [a] = (await r.admin.listar()).linhas
    await r.admin.apagar(a!.id)
    expect((await r.top()).map(l => l.nome)).toEqual(['B'])
  })
  it('zera o ranking e mantém os nomes, a não ser que peça para liberar', async () => {
    const r = criarRankingMemoria([], { uid: 'eu' })
    await r.salvar(e('Vani', 10))
    const progresso: number[] = []
    await r.admin.zerar(false, feitos => progresso.push(feitos))
    expect(await r.top()).toEqual([])
    expect(progresso.at(-1)).toBe(1)
    expect((await r.admin.nomes()).map(n => n.chave)).toEqual(['vani'])
    await r.salvar(e('Vani', 10))
    await r.admin.zerar(true, () => {})
    expect(await r.admin.nomes()).toEqual([])
  })
  it('liberar um nome deixa outro aparelho usar', async () => {
    const r = criarRankingMemoria([], { uid: 'eu', nomes: { vani: 'outro' } })
    expect(await r.donoDoNome('Vani')).toBe('outro')
    await r.admin.liberarNome('vani')
    expect(await r.donoDoNome('Vani')).toBe('livre')
  })
})
