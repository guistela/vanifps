import { describe, expect, it } from 'vitest'
import { TIPOS_ATIRADORES } from '../jogo/cacadaLogica'
import { monstrosQueUsam, semMidia, type ConfigsMonstros } from './monstros'

const cfgs: ConfigsMonstros = {
  galo: { fotoId: 'x', somVivoId: null, intervaloSeg: 2, somMorteId: null },
  rato: { fotoId: null, somVivoId: 'a', intervaloSeg: 3, somMorteId: 'x' },
  peru: { fotoId: 'y', somVivoId: null, intervaloSeg: 3, somMorteId: null },
  cuspidor: { fotoId: null, somVivoId: null, intervaloSeg: 3, somMorteId: null, projetilFotoId: 'z' },
}

describe('monstrosQueUsam', () => {
  it('acha a mídia em qualquer item', () => {
    expect(monstrosQueUsam('x', cfgs)).toEqual(['galo', 'rato'])
    expect(monstrosQueUsam('nada', cfgs)).toEqual([])
    expect(monstrosQueUsam('z', cfgs)).toEqual(['cuspidor'])
  })
})

describe('semMidia', () => {
  it('zera só as referências àquela mídia', () => {
    expect(semMidia(cfgs.rato!, 'x')).toEqual({ fotoId: null, somVivoId: 'a', intervaloSeg: 3, somMorteId: null })
    expect(semMidia(cfgs.cuspidor!, 'z').projetilFotoId).toBeNull()
  })
})

describe('atiradores', () => {
  it('só quem lança projétil ganha imagem do projétil', () => {
    expect(TIPOS_ATIRADORES).toEqual(['cuspidor', 'peruBlindado'])
  })
})
