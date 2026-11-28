import { describe, it, expect } from 'vitest'
import { passosDevidos, LOOKAHEAD_S, RESYNC_S } from './arcadeScheduler'

describe('passosDevidos', () => {
  it('agenda só o que cabe na janela e avança o estado', () => {
    const r = passosDevidos({ proximoEm: 10, passo: 0 }, 10, 0.15)
    expect(r.agendar).toEqual([{ em: 10, passo: 0 }])
    expect(r.estado).toEqual({ proximoEm: 10.15, passo: 1 })
  })
  it('nada a fazer quando o próximo passo ainda está longe', () => {
    expect(passosDevidos({ proximoEm: 11, passo: 3 }, 10, 0.15).agendar).toEqual([])
  })
  it('timer que dormiu pouco recupera os passos perdidos sem pular compasso', () => {
    const r = passosDevidos({ proximoEm: 10, passo: 0 }, 10.3, 0.15)
    expect(r.agendar.map(a => a.passo)).toEqual([0, 1, 2])
    expect(r.agendar.every(a => a.em < 10.3 + LOOKAHEAD_S)).toBe(true)
  })
  it('timer que dormiu muito ressincroniza no agora, sem despejar a fila', () => {
    const r = passosDevidos({ proximoEm: 10, passo: 5 }, 10 + RESYNC_S + 2, 0.15)
    expect(r.agendar[0]).toEqual({ em: 12.5, passo: 5 })
    expect(r.agendar.length).toBeLessThanOrEqual(2)
  })
})
