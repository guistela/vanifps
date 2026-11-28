import { describe, expect, it } from 'vitest'
import { escolherSonsVivos, midiaDoMonstro, somDeMonstroLiberado, somVivoDevido } from './somMonstro'
import type { ConfigsMonstros } from '../midia/monstros'
import type { Midia } from '../midia/tipos'

const midia: Midia = {
  fotos: [{ id: 'f1', dataUrl: 'data:image/jpeg;base64,A', tipo: 'comum' }],
  audios: [
    { id: 'a1', dataUrl: 'data:audio/wav;base64,A', nome: 'Có', segundos: 1 },
    { id: 'a2', dataUrl: 'data:audio/wav;base64,B', nome: 'Morri', segundos: 1 },
  ],
}

describe('midiaDoMonstro', () => {
  it('sem config: não configurado, tudo nulo', () => {
    expect(midiaDoMonstro('galo', {}, midia)).toEqual({ foto: null, somVivo: null, intervaloMs: 3000, somMorte: null, configurado: false })
  })
  it('resolve os ids na biblioteca', () => {
    const cfg: ConfigsMonstros = { galo: { fotoId: 'f1', somVivoId: 'a1', intervaloSeg: 2, somMorteId: 'a2' } }
    const m = midiaDoMonstro('galo', cfg, midia)
    expect(m.configurado).toBe(true)
    expect(m.foto?.id).toBe('f1')
    expect(m.somVivo?.id).toBe('a1')
    expect(m.somMorte?.id).toBe('a2')
    expect(m.intervaloMs).toBe(2000)
  })
  it('mídia apagada vira nulo só naquele item', () => {
    const cfg: ConfigsMonstros = { rato: { fotoId: 'sumiu', somVivoId: 'a1', intervaloSeg: 3, somMorteId: 'sumiu2' } }
    const m = midiaDoMonstro('rato', cfg, midia)
    expect(m.foto).toBeNull()
    expect(m.somMorte).toBeNull()
    expect(m.somVivo?.id).toBe('a1')
    expect(m.intervaloMs).toBe(3000)
  })
  it('chefe antigo usa a config do Galo Gigante', () => {
    const cfg: ConfigsMonstros = { galoGigante: { fotoId: 'f1', somVivoId: null, intervaloSeg: 2, somMorteId: null } }
    expect(midiaDoMonstro('chefe', cfg, midia).foto?.id).toBe('f1')
  })
})

describe('somVivoDevido', () => {
  const j = { x: 0, y: 0 }
  const vivo = { x: 3, y: 4, vida: 2 }
  it('toca na primeira vez dentro do raio', () => {
    expect(somVivoDevido(vivo, j, undefined, 2000, 1000)).toBe(true)
  })
  it('espera o intervalo', () => {
    expect(somVivoDevido(vivo, j, 1000, 2000, 2999)).toBe(false)
    expect(somVivoDevido(vivo, j, 1000, 2000, 3000)).toBe(true)
  })
  it('não toca longe nem morto', () => {
    expect(somVivoDevido({ x: 9, y: 0, vida: 2 }, j, undefined, 2000, 0)).toBe(false)
    expect(somVivoDevido({ ...vivo, vida: 0 }, j, undefined, 2000, 0)).toBe(false)
  })
  it('respeita o raio informado', () => {
    expect(somVivoDevido({ x: 9, y: 0, vida: 1 }, j, undefined, 2000, 0, 10)).toBe(true)
  })
})

describe('escolherSonsVivos', () => {
  const c = [{ id: 1, dist: 5 }, { id: 2, dist: 1 }, { id: 3, dist: 3 }]
  it('mais perto primeiro, até 2 juntos', () => {
    expect(escolherSonsVivos(c, 0)).toEqual([2, 3])
  })
  it('desconta o que já toca', () => {
    expect(escolherSonsVivos(c, 1)).toEqual([2])
    expect(escolherSonsVivos(c, 2)).toEqual([])
  })
  it('aceita outro teto', () => {
    expect(escolherSonsVivos(c, 0, 3)).toEqual([2, 3, 1])
  })
})

describe('somDeMonstroLiberado', () => {
  it('só toca com falas ligadas, som ligado e volume acima de zero', () => {
    expect(somDeMonstroLiberado({ falas: true, mudo: false, volume: 0.5 })).toBe(true)
    expect(somDeMonstroLiberado({ falas: false, mudo: false, volume: 1 })).toBe(false)
    expect(somDeMonstroLiberado({ falas: true, mudo: true, volume: 1 })).toBe(false)
    expect(somDeMonstroLiberado({ falas: true, mudo: false, volume: 0 })).toBe(false)
  })
})
