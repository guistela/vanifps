import { describe, expect, it } from 'vitest'
import { ganhoPorDistancia, panPorAngulo, quemFala } from './falas'

const j = { x: 0, y: 0 }
const bichos = [
  { id: 1, x: 5, y: 0 },
  { id: 2, x: 2, y: 0 },
  { id: 3, x: 10, y: 0 },
]

describe('quemFala', () => {
  it('escolhe o mais perto dentro do raio', () => {
    expect(quemFala(bichos, j, new Set(), 10_000, null)).toBe(2)
  })
  it('pula quem já falou nesta onda', () => {
    expect(quemFala(bichos, j, new Set([2]), 10_000, null)).toBe(1)
  })
  it('ignora quem está longe', () => {
    expect(quemFala(bichos, j, new Set([1, 2]), 10_000, null)).toBeNull()
  })
  it('espera o intervalo desde a última fala', () => {
    expect(quemFala(bichos, j, new Set(), 10_000, 8_000)).toBeNull()
    expect(quemFala(bichos, j, new Set(), 10_500, 8_000)).toBe(2)
  })
  it('respeita a config', () => {
    expect(quemFala(bichos, j, new Set([2]), 0, null, { distancia: 3, intervaloMs: 100 })).toBeNull()
    expect(quemFala(bichos, j, new Set([2]), 0, null, { distancia: 12, intervaloMs: 100 })).toBe(1)
  })
  it('sem inimigos ninguém fala', () => {
    expect(quemFala([], j, new Set(), 0, null)).toBeNull()
  })
})

describe('ganho e pan', () => {
  it('ganho cai com a distância e tem piso', () => {
    expect(ganhoPorDistancia(0)).toBe(1)
    expect(ganhoPorDistancia(3)).toBeLessThan(1)
    expect(ganhoPorDistancia(6)).toBe(0.25)
    expect(ganhoPorDistancia(60)).toBe(0.25)
  })
  it('pan segue o lado do ângulo', () => {
    expect(panPorAngulo(0)).toBe(0)
    expect(panPorAngulo(Math.PI / 2)).toBeCloseTo(1)
    expect(panPorAngulo(-Math.PI / 2)).toBeCloseTo(-1)
  })
})
