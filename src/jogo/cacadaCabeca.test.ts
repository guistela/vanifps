import { describe, expect, it } from 'vitest'
import { projetarCabeca } from './cacadaModelo'
import type { Inimigo, Jogador } from './cacadaLogica'

const L = 320, A = 200, F = 160, H = A / 2
const jogador = { x: 1, y: 1, ang: 0, vida: 100 } as unknown as Jogador
const bicho = (tipo: Inimigo['tipo'], x = 4) => ({ id: 1, tipo, x, y: 1, ang: Math.PI, vida: 10, passos: 0 }) as unknown as Inimigo

describe('projetarCabeca', () => {
  it('bicho bem na frente: cabeça no meio da tela, acima do horizonte', () => {
    const c = projetarCabeca(bicho('galinha'), jogador, L, A, F, H, 0)!
    expect(Math.abs(c.x - L / 2)).toBeLessThan(25)
    expect(c.y).toBeLessThan(H + A / 3 / 2)
    expect(c.raio).toBeGreaterThan(5)
    expect(c.z).toBeCloseTo(3, 0)
  })
  it('mais longe, cabeça menor', () => {
    const perto = projetarCabeca(bicho('galo', 3), jogador, L, A, F, H, 0)!
    const longe = projetarCabeca(bicho('galo', 8), jogador, L, A, F, H, 0)!
    expect(longe.raio).toBeLessThan(perto.raio)
  })
  it('atrás do jogador não aparece', () => {
    expect(projetarCabeca(bicho('galinha', -3), jogador, L, A, F, H, 0)).toBeNull()
  })
  it('o rato tem a cabeça perto do chão', () => {
    const rato = projetarCabeca(bicho('rato'), jogador, L, A, F, H, 0)!
    const galinha = projetarCabeca(bicho('galinha'), jogador, L, A, F, H, 0)!
    expect(rato.y).toBeGreaterThan(galinha.y)
  })
})

describe('projetarCabeca da velhinha', () => {
  it('cabeça para a frente e baixa: mais perto do jogador que o corpo e abaixo do alto do corpo', () => {
    const c = projetarCabeca(bicho('velhinha', 5), jogador, L, A, F, H, 0)!
    expect(c.z).toBeLessThan(4 - 0.15)
    expect(c.raio).toBeGreaterThan(3)
    // Topo do corpo de pé seria 0.93 × escala; a cabeça fica bem abaixo.
    const alturaCabeca = 0.5 - (c.y - H) * c.z / A
    expect(alturaCabeca).toBeLessThan(0.93 * 1.5)
  })
})
