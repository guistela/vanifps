import { describe, expect, it } from 'vitest'
import {
  BONUS_HEADSHOT, GRAVIDADE_SANGUE, MAX_SANGUE, MULT_HEADSHOT, RECARGA_PODER_MS,
  INVULNERAVEL_MS, RESPAWN_MS, VIDAS_JOGADOR, afastarDoInicio, aoMorrer, contagemRespawn, emRespawn, invulneravel,
  adicionarSangue, alvoArrancaOlho, aplicarArrancaOlho, atualizarSangue, cargaPoder, chefesNaBarra, danoDoAcerto,
  ehHeadshot, gerarSangue, poderPronto, pontosDoAbate, qtdSangue, type GotaSangue,
} from './cacadaEfeitos'
import { DIFICULDADES, MAPA, pontosAbate, type Inimigo, type Jogador } from './cacadaLogica'

const j: Jogador = { x: 1.5, y: 1.5, ang: 0, vida: 100 }
const bicho = (id: number, x: number, y = 1.5, extra: Partial<Inimigo> = {}): Inimigo =>
  ({ id, x, y, vida: 3, tipo: 'galinha', proximoAtaqueEm: 0, ...extra })

describe('recarga do arranca-olho', () => {
  it('nunca usado: pronto e carga cheia', () => {
    expect(poderPronto(null, 0)).toBe(true)
    expect(cargaPoder(null, 0)).toBe(1)
  })
  it('logo depois do uso: vazio; na metade: 0,5; no fim: pronto', () => {
    expect(poderPronto(1000, 1000)).toBe(false)
    expect(cargaPoder(1000, 1000)).toBe(0)
    expect(cargaPoder(1000, 1000 + RECARGA_PODER_MS / 2)).toBeCloseTo(0.5)
    expect(poderPronto(1000, 1000 + RECARGA_PODER_MS - 1)).toBe(false)
    expect(poderPronto(1000, 1000 + RECARGA_PODER_MS)).toBe(true)
    expect(cargaPoder(1000, 1000 + RECARGA_PODER_MS * 3)).toBe(1)
  })
  it('recarga de 25 s', () => {
    expect(RECARGA_PODER_MS).toBe(25_000)
  })
})

describe('aplicarArrancaOlho', () => {
  it('bicho comum morre na hora', () => {
    expect(aplicarArrancaOlho(bicho(1, 3, 1.5, { vida: 7, tipo: 'peru' }), 7)).toEqual({ vida: 0, morreu: true })
  })
  it('chefe perde metade da vida máxima', () => {
    expect(aplicarArrancaOlho(bicho(1, 3, 1.5, { vida: 30, tipo: 'peruBlindado' }), 30)).toEqual({ vida: 15, morreu: false })
  })
  it('chefe com metade ou menos morre', () => {
    expect(aplicarArrancaOlho(bicho(1, 3, 1.5, { vida: 15, tipo: 'galoGigante' }), 30)).toEqual({ vida: 0, morreu: true })
    expect(aplicarArrancaOlho(bicho(1, 3, 1.5, { vida: 4, tipo: 'galinhaMae' }), 30)).toEqual({ vida: 0, morreu: true })
  })
})

describe('alvoArrancaOlho', () => {
  it('prefere quem está na mira', () => {
    const naMira = bicho(1, 6)
    const pertoDeLado = bicho(2, 3.2, 2.3)
    expect(alvoArrancaOlho(j, [pertoDeLado, naMira], MAPA)).toBe(1)
  })
  it('sem ninguém na mira: o mais perto à frente, até 8 células', () => {
    const lado = bicho(1, 4, 2.6)
    const longe = bicho(2, 5, 3.3)
    expect(alvoArrancaOlho(j, [longe, lado], MAPA)).toBe(1)
  })
  it('ignora quem está atrás, longe demais ou atrás de parede', () => {
    expect(alvoArrancaOlho(j, [bicho(1, 1.2, 1.2)], MAPA)).toBeNull()
    expect(alvoArrancaOlho({ ...j, x: 5.5 }, [bicho(1, 14.5, 2.5)], MAPA)).toBeNull()
    expect(alvoArrancaOlho({ ...j, x: 2.5, y: 4.5, ang: 0 }, [bicho(1, 4.5, 4.5)], MAPA)).toBeNull()
  })
  it('sem inimigos: null', () => {
    expect(alvoArrancaOlho(j, [], MAPA)).toBeNull()
  })
})

describe('ehHeadshot', () => {
  const cabeca = { x: 160, y: 100, raio: 10 }
  it('mira dentro do círculo da cabeça', () => {
    expect(ehHeadshot(cabeca, 160, 100)).toBe(true)
    expect(ehHeadshot(cabeca, 168, 104)).toBe(true)
  })
  it('mira fora do círculo', () => {
    expect(ehHeadshot(cabeca, 172, 100)).toBe(false)
    expect(ehHeadshot(cabeca, 160, 111)).toBe(false)
  })
  it('sem cabeça na tela: nunca', () => {
    expect(ehHeadshot(null, 160, 100)).toBe(false)
  })
})

describe('dano e pontos do headshot', () => {
  it('headshot dobra o dano', () => {
    expect(MULT_HEADSHOT).toBe(2)
    expect(danoDoAcerto(3, true)).toBe(6)
    expect(danoDoAcerto(3, false)).toBe(3)
  })
  it('abate por headshot vale 50% a mais', () => {
    const cfg = DIFICULDADES.normal
    expect(BONUS_HEADSHOT).toBe(1.5)
    expect(pontosDoAbate('galinha', cfg, false)).toBe(pontosAbate('galinha', cfg))
    expect(pontosDoAbate('galinha', cfg, true)).toBe(Math.round(pontosAbate('galinha', cfg) * 1.5))
    expect(Number.isInteger(pontosDoAbate('galo', { ...cfg, multPontos: 1.5 }, true))).toBe(true)
  })
})

describe('sangue', () => {
  const gota = (extra: Partial<GotaSangue> = {}): GotaSangue => ({ x: 100, y: 50, vx: 10, vy: 0, vida: 500, vidaMax: 500, tam: 2, z: 3, ...extra })

  it('atualizar move, aplica gravidade e gasta a vida', () => {
    const [g] = atualizarSangue([gota()], 0.1)
    expect(g.x).toBeCloseTo(101)
    expect(g.vy).toBeCloseTo(GRAVIDADE_SANGUE * 0.1)
    expect(g.y).toBeGreaterThan(50)
    expect(g.vida).toBeCloseTo(400)
  })
  it('gota sem vida some', () => {
    expect(atualizarSangue([gota({ vida: 50 }), gota()], 0.1)).toHaveLength(1)
  })
  it('não muda a lista recebida', () => {
    const lista = [gota()]
    atualizarSangue(lista, 0.1)
    expect(lista[0].x).toBe(100)
  })
  it('mais dano, mais sangue; headshot triplica', () => {
    expect(qtdSangue(5, false)).toBeGreaterThan(qtdSangue(1, false))
    expect(qtdSangue(2, true)).toBe(qtdSangue(2, false) * 3)
  })
  it('gerar cria a quantidade pedida na origem, espalhadas', () => {
    let s = 0
    const rng = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    const gotas = gerarSangue(100, 60, 4, 20, false, rng)
    expect(gotas).toHaveLength(20)
    for (const g of gotas) {
      expect(g.x).toBe(100)
      expect(g.y).toBe(60)
      expect(g.z).toBe(4)
    }
    expect(new Set(gotas.map(g => Math.sign(g.vx))).size).toBeGreaterThan(1)
    const grandes = gerarSangue(100, 60, 4, 20, true, rng)
    const media = (l: GotaSangue[]) => l.reduce((a, g) => a + g.tam, 0) / l.length
    expect(media(grandes)).toBeGreaterThan(media(gotas))
  })
  it('teto de partículas: guarda as mais novas', () => {
    const velhas = Array.from({ length: MAX_SANGUE }, () => gota({ x: 1 }))
    const novas = Array.from({ length: 10 }, () => gota({ x: 2 }))
    const r = adicionarSangue(velhas, novas)
    expect(r).toHaveLength(MAX_SANGUE)
    expect(r.slice(-10).every(g => g.x === 2)).toBe(true)
  })
})

describe('chefesNaBarra', () => {
  const chefe = (id: number, vida: number, vidaMax: number): Inimigo => bicho(id, 5, 5, { tipo: 'galoGigante', vida, vidaMax })
  it('sem chefe vivo: lista vazia', () => {
    expect(chefesNaBarra([bicho(1, 3)])).toEqual([])
  })
  it('um chefe: ele', () => {
    expect(chefesNaBarra([bicho(1, 3), chefe(2, 10, 20)]).map(c => c.id)).toEqual([2])
  })
  it('vários: no máximo 2, o mais ferido primeiro', () => {
    const r = chefesNaBarra([chefe(1, 18, 20), chefe(2, 5, 20), chefe(3, 10, 20)])
    expect(r.map(c => c.id)).toEqual([2, 3])
  })
  it('sem vidaMax: usa a vida atual como máximo', () => {
    expect(chefesNaBarra([bicho(1, 5, 5, { tipo: 'galinhaMae', vida: 9 })])[0]).toMatchObject({ id: 1, vida: 9, vidaMax: 9 })
  })
})

describe('respawn', () => {
  it('3 vidas, volta em 3 s, 2 s de proteção', () => {
    expect(VIDAS_JOGADOR).toBe(3)
    expect(RESPAWN_MS).toBe(3000)
    expect(INVULNERAVEL_MS).toBe(2000)
  })
  it('cair com vidas sobrando: perde uma e volta depois', () => {
    expect(aoMorrer(3, 1000)).toEqual({ fimDeJogo: false, vidasRestantes: 2, voltaEm: 1000 + RESPAWN_MS })
    expect(aoMorrer(2, 50)).toEqual({ fimDeJogo: false, vidasRestantes: 1, voltaEm: 50 + RESPAWN_MS })
  })
  it('a terceira queda é fim de jogo', () => {
    expect(aoMorrer(1, 1000)).toEqual({ fimDeJogo: true, vidasRestantes: 0, voltaEm: null })
  })
  it('emRespawn até a hora de voltar', () => {
    expect(emRespawn(null, 0)).toBe(false)
    expect(emRespawn(4000, 3999)).toBe(true)
    expect(emRespawn(4000, 4000)).toBe(false)
  })
  it('contagem 3, 2, 1', () => {
    expect(contagemRespawn(4000, 1000)).toBe(3)
    expect(contagemRespawn(4000, 2001)).toBe(2)
    expect(contagemRespawn(4000, 3500)).toBe(1)
    expect(contagemRespawn(4000, 4000)).toBe(0)
  })
  it('invulnerável até o fim da proteção', () => {
    expect(invulneravel(null, 0)).toBe(false)
    expect(invulneravel(5000, 4999)).toBe(true)
    expect(invulneravel(5000, 5000)).toBe(false)
  })
  it('afasta do ponto de volta quem está a menos de 3 células, sem empilhar', () => {
    const inicio = { x: 1.5, y: 1.5 }
    const perto = [bicho(1, 2.5, 1.5), bicho(2, 1.5, 3.5)]
    const longe = bicho(3, 12.5, 12.5)
    const r = afastarDoInicio([...perto, longe], inicio, MAPA)
    expect(r.find(i => i.id === 3)).toEqual(longe)
    for (const i of r) {
      expect(Math.hypot(i.x - inicio.x, i.y - inicio.y)).toBeGreaterThanOrEqual(3)
      expect(MAPA[Math.floor(i.y)][Math.floor(i.x)]).toBe(0)
    }
    expect(new Set(r.map(i => `${Math.floor(i.x)},${Math.floor(i.y)}`)).size).toBe(3)
  })
})
