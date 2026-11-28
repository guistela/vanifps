import { describe, expect, it } from 'vitest'
import { ALCANCE_ESCADA, VEL_ESCADA, atualizarCacos, atualizarEscadas, lancarEscada, quebrarEscada } from './cacadaEscadas'
import { empurrar, type Inimigo, type Jogador } from './cacadaLogica'

// Corredor 12×3 com parede em volta e um corredor longo 20×3.
const corredor = (largura: number) => [
  Array(largura).fill(1),
  [1, ...Array(largura - 2).fill(0), 1],
  Array(largura).fill(1),
]
const jogador = (x = 1.5, ang = 0, pitch = 0): Jogador => ({ x, y: 1.5, ang, vida: 100, pitch })
const bicho = (id: number, x: number, tipo: Inimigo['tipo'] = 'galinha'): Inimigo => ({ id, x, y: 1.5, vida: 10, tipo, proximoAtaqueEm: 0 })

describe('lancarEscada', () => {
  it('sai da frente do jogador na direção da mira, um pouco abaixo do olho', () => {
    const e = lancarEscada(jogador(1.5, 0))
    expect(e.x).toBeGreaterThan(1.5)
    expect(e.y).toBeCloseTo(1.5)
    expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(VEL_ESCADA)
    expect(e.vx).toBeGreaterThan(0)
    expect(e.z).toBeLessThan(0.5)
    expect(e.z).toBeGreaterThan(0.3)
    expect(e.percorrido).toBe(0)
  })
  it('sobe até cruzar a linha da mira uns 6 passos à frente: não fica escondida atrás da mira', () => {
    const e = lancarEscada(jogador())
    const t = (6 - 0.3) / VEL_ESCADA
    expect(e.z + e.vz * t).toBeCloseTo(0.5, 2)
  })
  it('olhar para cima faz a escada subir', () => {
    expect(lancarEscada(jogador(1.5, 0, 0.3)).vz).toBeGreaterThan(0)
  })
})

describe('atualizarEscadas', () => {
  it('viaja ~9 células por segundo', () => {
    const mapa = corredor(20)
    let es = [lancarEscada(jogador())]
    const x0 = es[0].x
    for (let k = 0; k < 10; k++) es = atualizarEscadas(es, [], mapa, 0.05).escadas
    expect(es).toHaveLength(1)
    expect(es[0].x - x0).toBeCloseTo(VEL_ESCADA * 0.5, 1)
  })
  it('bate na parede e quebra', () => {
    const mapa = corredor(6)
    const r = atualizarEscadas([lancarEscada(jogador(3.5))], [], mapa, 1)
    expect(r.escadas).toHaveLength(0)
    expect(r.quebras).toHaveLength(1)
    expect(r.quebras[0].x).toBeLessThan(5)
    expect(r.acertos).toHaveLength(0)
  })
  it('acerta o primeiro bicho no caminho e some', () => {
    const mapa = corredor(20)
    const r = atualizarEscadas([lancarEscada(jogador())], [bicho(2, 6.5), bicho(1, 4.5)], mapa, 1)
    expect(r.escadas).toHaveLength(0)
    expect(r.acertos).toHaveLength(1)
    expect(r.acertos[0].id).toBe(1)
    expect(r.acertos[0].dirX).toBeCloseTo(1)
    expect(r.quebras).toHaveLength(0)
  })
  it('passa por cima de bicho baixo quando voa alto', () => {
    const mapa = corredor(20)
    const r = atualizarEscadas([{ ...lancarEscada(jogador()), z: 0.9, vz: 0 }], [bicho(1, 4.5, 'rato')], mapa, 0.5)
    expect(r.acertos).toHaveLength(0)
  })
  it('some ao passar do alcance, sem quebrar', () => {
    const mapa = corredor(40)
    let es = [lancarEscada(jogador())]
    let quebras = 0
    for (let k = 0; k < 40 && es.length; k++) {
      const r = atualizarEscadas(es, [], mapa, 0.05)
      es = r.escadas
      quebras += r.quebras.length
    }
    expect(es).toHaveLength(0)
    expect(quebras).toBe(0)
    const ultimo = atualizarEscadas([{ ...lancarEscada(jogador()), percorrido: ALCANCE_ESCADA - 0.01 }], [], mapa, 0.05)
    expect(ultimo.escadas).toHaveLength(0)
  })
})

describe('empurrar', () => {
  it('derruba o bicho para trás, sem atravessar parede', () => {
    const mapa = corredor(8)
    expect(empurrar(bicho(1, 4.5), 1, 0, 0.5, mapa).x).toBeCloseTo(5)
    expect(empurrar(bicho(1, 6.4), 1, 0, 2, mapa).x).toBeLessThan(7)
  })
})

describe('cacos', () => {
  it('a escada quebra em 3 degraus que caem e somem', () => {
    const seq = [0.1, 0.5, 0.9, 0.3, 0.7, 0.2, 0.4, 0.6, 0.8]
    let k = 0
    let cacos = quebrarEscada({ x: 2, y: 1.5, z: 0.5 }, () => seq[k++ % seq.length])
    expect(cacos).toHaveLength(3)
    const z0 = cacos[0].z
    cacos = atualizarCacos(cacos, 0.1)
    expect(cacos[0].z).toBeLessThan(z0 + 0.2)
    for (let i = 0; i < 30; i++) cacos = atualizarCacos(cacos, 0.1)
    expect(cacos).toHaveLength(0)
  })
  it('degrau solto não atravessa a parede', () => {
    const mapa = corredor(6)
    let cacos = [{ x: 4.9, y: 1.5, z: 0.5, vx: 3, vy: 0, vz: 0, giro: 0, vida: 0.9 }]
    for (let i = 0; i < 5; i++) cacos = atualizarCacos(cacos, 0.1, mapa)
    expect(cacos[0].x).toBeLessThan(5)
  })
})
