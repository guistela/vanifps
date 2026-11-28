import { describe, expect, it } from 'vitest'
import { monstrosQueUsam, semMidia, type ConfigsMonstros } from './monstros'

const cfgs: ConfigsMonstros = {
  galo: { fotoId: 'x', somVivoId: null, intervaloSeg: 2, somMorteId: null },
  rato: { fotoId: null, somVivoId: 'a', intervaloSeg: 3, somMorteId: 'x' },
  peru: { fotoId: 'y', somVivoId: null, intervaloSeg: 3, somMorteId: null },
}

describe('monstrosQueUsam', () => {
  it('acha a mídia em qualquer item', () => {
    expect(monstrosQueUsam('x', cfgs)).toEqual(['galo', 'rato'])
    expect(monstrosQueUsam('nada', cfgs)).toEqual([])
  })
})

describe('semMidia', () => {
  it('zera só as referências àquela mídia', () => {
    expect(semMidia(cfgs.rato!, 'x')).toEqual({ fotoId: null, somVivoId: 'a', intervaloSeg: 3, somMorteId: null })
  })
})
