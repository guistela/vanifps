import { describe, expect, it } from 'vitest'
import { olharComMouse, MOVIMENTO_MAX_PX } from './cacadaMouse'

describe('olharComMouse', () => {
  it('mouse para a direita gira para a direita; para cima olha para cima', () => {
    const r = olharComMouse(100, -50)
    expect(r.giro).toBeGreaterThan(0)
    expect(r.incl).toBeGreaterThan(0)
  })
  it('parado não mexe', () => {
    expect(olharComMouse(0, 0)).toEqual({ giro: 0, incl: 0 })
  })
  it('corta o salto do navegador ao travar o ponteiro', () => {
    expect(olharComMouse(5000, 0)).toEqual(olharComMouse(MOVIMENTO_MAX_PX, 0))
    expect(olharComMouse(0, -5000)).toEqual(olharComMouse(0, -MOVIMENTO_MAX_PX))
  })
  it('é mais fino que o arraste do dedo', () => {
    expect(olharComMouse(1, 0).giro).toBeLessThan(0.012)
  })
})
