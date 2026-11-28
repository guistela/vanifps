import { describe, expect, it } from 'vitest'
import { fotoDoInimigo, indiceDoClipe } from './fotosInimigo'

const comuns = [{ id: 'a', tipo: 'comum' as const }, { id: 'b', tipo: 'comum' as const }, { id: 'c' }]
const chefe = { id: 'x', tipo: 'chefe' as const }

describe('fotoDoInimigo', () => {
  it('sem fotos devolve null', () => {
    expect(fotoDoInimigo(1, 'galinha', [])).toBeNull()
  })
  it('é estável para o mesmo id', () => {
    const f = fotoDoInimigo(7, 'galo', comuns)
    for (let k = 0; k < 5; k++) expect(fotoDoInimigo(7, 'galo', comuns)).toBe(f)
  })
  it('espalha ids diferentes entre as fotos', () => {
    const usadas = new Set([0, 1, 2, 3, 4, 5].map(id => fotoDoInimigo(id, 'galinha', comuns)))
    expect(usadas).toEqual(new Set(['a', 'b', 'c']))
  })
  it('chefe prefere foto de chefe', () => {
    for (const id of [0, 1, 2, 9]) expect(fotoDoInimigo(id, 'galoGigante', [...comuns, chefe])).toBe('x')
    expect(fotoDoInimigo(3, 'chefe', [...comuns, chefe])).toBe('x')
  })
  it('chefe sem foto de chefe usa uma comum', () => {
    expect(['a', 'b', 'c']).toContain(fotoDoInimigo(4, 'peruBlindado', comuns))
  })
  it('bicho comum não usa foto de chefe se houver comum', () => {
    for (const id of [0, 1, 2, 3, 4]) expect(fotoDoInimigo(id, 'galinha', [chefe, ...comuns])).not.toBe('x')
  })
  it('bicho comum usa foto de chefe se só houver ela', () => {
    expect(fotoDoInimigo(5, 'rato', [chefe])).toBe('x')
  })
  it('aceita id negativo', () => {
    expect(['a', 'b', 'c']).toContain(fotoDoInimigo(-4, 'galinha', comuns))
  })
})

describe('indiceDoClipe', () => {
  it('sem clipes devolve null', () => {
    expect(indiceDoClipe(3, 0)).toBeNull()
  })
  it('fica dentro do intervalo', () => {
    expect(indiceDoClipe(7, 3)).toBe(1)
    expect(indiceDoClipe(-1, 3)).toBe(2)
  })
})
