import { describe, expect, it } from 'vitest'
import { AUDIO_MAX_CHARS, FOTO_MAX_CHARS, dimensoesReduzidas, erroAudio, erroFoto } from './limites'

describe('erroFoto', () => {
  it('aceita JPEG pequeno', () => {
    expect(erroFoto('data:image/jpeg;base64,AAAA')).toBeNull()
  })
  it('recusa o que não é imagem', () => {
    expect(erroFoto('data:audio/webm;base64,AAAA')).toMatch(/imagem/)
  })
  it('recusa acima do teto', () => {
    expect(erroFoto('data:image/jpeg;base64,' + 'A'.repeat(FOTO_MAX_CHARS))).toMatch(/grande/)
  })
})

describe('erroAudio', () => {
  it('aceita áudio curto', () => {
    expect(erroAudio('data:audio/webm;base64,AAAA', 3)).toBeNull()
  })
  it('recusa acima de 20 s', () => {
    expect(erroAudio('data:audio/webm;base64,AAAA', 25)).toMatch(/20 s/)
  })
  it('recusa duração inválida', () => {
    expect(erroAudio('data:audio/webm;base64,AAAA', Number.NaN)).toMatch(/duração/)
  })
  it('recusa acima do teto de caracteres', () => {
    expect(erroAudio('data:audio/mp4;base64,' + 'A'.repeat(AUDIO_MAX_CHARS), 5)).toMatch(/pesado/)
  })
  it('recusa o que não é áudio', () => {
    expect(erroAudio('data:image/png;base64,AAAA', 2)).toMatch(/áudio/)
  })
})

describe('dimensoesReduzidas', () => {
  it('limita o lado maior e mantém a proporção', () => {
    expect(dimensoesReduzidas(1024, 768)).toEqual({ w: 256, h: 192 })
    expect(dimensoesReduzidas(300, 1200)).toEqual({ w: 64, h: 256 })
  })
  it('não amplia imagem pequena', () => {
    expect(dimensoesReduzidas(100, 50)).toEqual({ w: 100, h: 50 })
  })
})
