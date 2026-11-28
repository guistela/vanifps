import { describe, expect, it } from 'vitest'
import { chaveDoNome, limparNome, NOME_MAX } from './nome'

describe('limparNome', () => {
  it('apara as pontas e junta espaços', () => {
    expect(limparNome('  Vani   da   Granja  ')).toBe('Vani da Granja')
  })
  it('tira caracteres de controle', () => {
    expect(limparNome('Va\u0000ni\u0007\n')).toBe('Vani')
    expect(limparNome('Va\tni')).toBe('Va ni')
  })
  it('corta em 20 caracteres', () => {
    expect(NOME_MAX).toBe(20)
    expect(limparNome('a'.repeat(30))).toBe('a'.repeat(20))
  })
  it('não deixa espaço no fim depois do corte', () => {
    expect(limparNome('a'.repeat(19) + ' bcd')).toBe('a'.repeat(19))
  })
  it('vazio vira null', () => {
    expect(limparNome('')).toBeNull()
    expect(limparNome('   ')).toBeNull()
    expect(limparNome('\u0000\u001f')).toBeNull()
  })
  it('não parte emoji ao meio', () => {
    expect(limparNome('🐔'.repeat(25))).toBe('🐔'.repeat(10))
  })
})

describe('chaveDoNome', () => {
  it('ignora caixa, acento e espaços repetidos', () => {
    expect(chaveDoNome('José  Silva')).toBe('jose-silva')
    expect(chaveDoNome('jose silva')).toBe('jose-silva')
    expect(chaveDoNome('  JOSÉ SILVA ')).toBe('jose-silva')
  })
  it('só fica a-z, 0-9 e hífen, sem hífen sobrando', () => {
    expect(chaveDoNome('Vani & Cia 2')).toBe('vani-cia-2')
    expect(chaveDoNome('Ação!')).toBe('acao')
    expect(chaveDoNome('🐔 Galo 🐔')).toBe('galo')
  })
  it('nome sem letra nem número vira null', () => {
    expect(chaveDoNome('🐔🐔')).toBeNull()
    expect(chaveDoNome('   ')).toBeNull()
    expect(chaveDoNome('!!!')).toBeNull()
  })
  it('cabe no regex da regra', () => {
    expect(chaveDoNome('a'.repeat(30))).toMatch(/^[a-z0-9-]{1,40}$/)
  })
})
