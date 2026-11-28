import { describe, expect, it } from 'vitest'
import { BONUS_CELULAR, comBonusCelular, bonusOnda, 
  posicaoDoDrop,
  DIST_DROP_ABATE,
  intensidadeAcerto,
  sortearDropNoChao,
  devoSoltarDrop,
  ANDARES,
  ARENAS,
  CHEFES,
  DIFICULDADES,
  INICIO,
  MAPA,
  PITCH_MAX,
  STATS_INIMIGO,
  andar,
  altitude,
  atirar,
  avancarProjeteis,
  ehChefe,
  ehParede,
  inclinar,
  faseDaOnda,
  lancarRaio,
  montarOnda,
  moverInimigos,
  pontosAbate,
  rotasAte,
  type Inimigo,
  type Jogador,
  type Projetil,
  type TipoInimigo,
} from './cacadaLogica'

const jogadorEm = (x: number, y: number, ang = 0): Jogador => ({ x, y, ang, vida: 100 })
const galinha = (id: number, x: number, y: number, vida = 2): Inimigo =>
  ({ id, x, y, vida, tipo: 'galinha', proximoAtaqueEm: 0 })
const inimigo = (tipo: TipoInimigo, id: number, x: number, y: number, extra: Partial<Inimigo> = {}): Inimigo =>
  ({ id, x, y, vida: STATS_INIMIGO[tipo].vida, tipo, proximoAtaqueEm: 0, ...extra })

describe('mapa', () => {
  it('tem borda fechada', () => {
    const alt = MAPA.length
    const larg = MAPA[0].length
    for (let x = 0; x < larg; x++) {
      expect(ehParede(x + 0.5, 0.5)).toBe(true)
      expect(ehParede(x + 0.5, alt - 0.5)).toBe(true)
    }
    for (let y = 0; y < alt; y++) {
      expect(ehParede(0.5, y + 0.5)).toBe(true)
      expect(ehParede(larg - 0.5, y + 0.5)).toBe(true)
    }
  })

  it('trata fora do mapa como parede', () => {
    expect(ehParede(-3, -3)).toBe(true)
    expect(ehParede(999, 999)).toBe(true)
  })
})

describe('lancarRaio', () => {
  it('mede a distância até a parede à frente', () => {
    // Célula (1,1) é livre; a borda esquerda está em x = 1.
    const r = lancarRaio(1.5, 1.5, Math.PI)
    expect(r.dist).toBeCloseTo(0.5, 5)
  })
})

describe('andar', () => {
  it('avança na direção do ângulo', () => {
    const j = andar(jogadorEm(1.5, 1.5, 0), 0.3, 0)
    expect(j.x).toBeCloseTo(1.8, 5)
    expect(j.y).toBeCloseTo(1.5, 5)
  })

  it('não atravessa parede', () => {
    const j = andar(jogadorEm(1.5, 1.5, Math.PI), 5, 0)
    expect(j.x).toBeGreaterThan(1)
  })

  it('gira sem sair do lugar', () => {
    const j = andar(jogadorEm(1.5, 1.5, 0), 0, 0.5)
    expect(j.ang).toBeCloseTo(0.5, 5)
    expect(j.x).toBe(1.5)
  })
})

describe('atirar', () => {
  it('acerta o inimigo na mira', () => {
    const r = atirar(jogadorEm(1.5, 1.5, 0), [galinha(1, 3.5, 1.5)])
    expect(r.acertou).toBe(1)
  })

  it('erra o inimigo fora da mira', () => {
    const r = atirar(jogadorEm(1.5, 1.5, 0), [galinha(1, 1.5, 3.5)])
    expect(r.acertou).toBeNull()
  })

  it('acerta o mais perto quando há dois na mira', () => {
    const r = atirar(jogadorEm(1.5, 1.5, 0), [galinha(1, 4.5, 1.5), galinha(2, 2.5, 1.5)])
    expect(r.acertou).toBe(2)
  })
})

describe('moverInimigos', () => {
  it('aproxima o inimigo do jogador', () => {
    const cfg = DIFICULDADES.normal
    const antes = galinha(1, 4.5, 1.5)
    const { inimigos } = moverInimigos([antes], jogadorEm(1.5, 1.5), cfg, 1, 0)
    expect(inimigos[0].x).toBeLessThan(antes.x)
  })

  it('causa dano ao encostar, respeitando a cadência', () => {
    const cfg = DIFICULDADES.normal
    const perto = galinha(1, 1.9, 1.5)
    const r1 = moverInimigos([perto], jogadorEm(1.5, 1.5), cfg, 0.016, 1000)
    expect(r1.dano).toBe(cfg.danoInimigo)
    const r2 = moverInimigos(r1.inimigos, jogadorEm(1.5, 1.5), cfg, 0.016, 1001)
    expect(r2.dano).toBe(0)
  })
})

describe('dificuldade', () => {
  it('difícil bate mais forte e pontua mais que fácil', () => {
    expect(DIFICULDADES.dificil.danoInimigo).toBeGreaterThan(DIFICULDADES.facil.danoInimigo)
    expect(DIFICULDADES.dificil.velInimigo).toBeGreaterThan(DIFICULDADES.facil.velInimigo)
    expect(DIFICULDADES.dificil.multPontos).toBeGreaterThan(DIFICULDADES.facil.multPontos)
  })
})

describe('montarOnda', () => {
  it('cresce o número de inimigos a cada onda', () => {
    const cfg = DIFICULDADES.normal
    const j = jogadorEm(1.5, 1.5)
    expect(montarOnda(2, cfg, j, 1).length).toBeGreaterThan(montarOnda(1, cfg, j, 1).length)
  })

  it('nasce longe do jogador e fora das paredes', () => {
    const j = jogadorEm(1.5, 1.5)
    for (const i of montarOnda(4, DIFICULDADES.dificil, j, 7)) {
      expect(ehParede(i.x, i.y)).toBe(false)
      expect(Math.hypot(i.x - j.x, i.y - j.y)).toBeGreaterThanOrEqual(4)
    }
  })

  it('guarda a vida máxima de cada um ao nascer', () => {
    const j = jogadorEm(1.5, 1.5)
    for (const i of montarOnda(4, DIFICULDADES.normal, j, 3)) expect(i.vidaMax).toBe(i.vida)
  })

  it('traz um chefe só na última onda do andar', () => {
    const j = jogadorEm(1.5, 1.5)
    const chefes = (onda: number) => montarOnda(onda, DIFICULDADES.normal, j, 3).filter(i => ehChefe(i.tipo))
    expect(chefes(4)).toHaveLength(1)
    expect(chefes(3)).toHaveLength(0)
    expect(chefes(5)).toHaveLength(0)
    expect(chefes(8)[0].tipo).toBe(faseDaOnda(8).tipoChefe)
  })

  it('usa só os tipos do elenco do andar e nasce longe do jogador', () => {
    const j = jogadorEm(INICIO.x, INICIO.y)
    for (let onda = 1; onda <= 16; onda++) {
      const fase = faseDaOnda(onda)
      const permitidos = new Set<TipoInimigo>([...fase.arena.elenco, ...(fase.tipoChefe ? [fase.tipoChefe] : [])])
      for (const i of montarOnda(onda, DIFICULDADES.dificil, j, onda * 3, fase.arena.mapa)) {
        expect(permitidos.has(i.tipo)).toBe(true)
        expect(ehParede(i.x, i.y, fase.arena.mapa)).toBe(false)
        expect(Math.hypot(i.x - j.x, i.y - j.y)).toBeGreaterThanOrEqual(4)
      }
    }
  })

  it('reforça a vida na segunda volta dos andares', () => {
    const j = jogadorEm(1.5, 1.5)
    const volta = ANDARES.length * 4
    const vida = (onda: number) => montarOnda(onda, DIFICULDADES.normal, j, 5).find(i => ehChefe(i.tipo))!.vida
    expect(faseDaOnda(4 + volta).multDificuldade).toBeGreaterThan(1)
    expect(vida(4 + volta)).toBeGreaterThan(vida(4))
  })
})

describe('arenas e reposicionamento', () => {
  it.each(ARENAS)('conecta a arena $nome e gera ondas em células alcançáveis', ({ mapa }) => {
    const j = jogadorEm(1.5, 1.5)
    const rotas = rotasAte(j, mapa)
    const largura = mapa[0].length
    expect(mapa.every(linha => linha.length === largura)).toBe(true)
    expect(rotas.size).toBe(mapa.flat().filter(celula => celula === 0).length)
    const onda = montarOnda(10, DIFICULDADES.dificil, j, 2, mapa)
    expect(onda).toHaveLength(16)
    for (const i of onda) {
      expect(rotas.has(Math.floor(i.y) * largura + Math.floor(i.x))).toBe(true)
    }
  })

  it('permite deslocamento lateral enquanto muda de direção', () => {
    const j = andar(jogadorEm(1.5, 1.5), 0, Math.PI / 2, -0.35)
    expect(j.x).toBeCloseTo(1.85)
    expect(j.y).toBeCloseTo(1.5)
    expect(j.ang).toBeCloseTo(Math.PI / 2)
  })

  it('limita o alcance corpo a corpo e respeita paredes da arena selecionada', () => {
    const alvo = galinha(1, 3.5, 1.5)
    const j = jogadorEm(1.5, 1.5)
    expect(atirar(j, [alvo], MAPA, 1.25).acertou).toBeNull()
    expect(atirar(j, [galinha(2, 2.5, 1.5)], MAPA, 1.25).acertou).toBe(2)
    const mapa = ARENAS[1].mapa
    expect(atirar(jogadorEm(1.5, 2.5), [galinha(3, 5.5, 2.5)], mapa).acertou).toBeNull()
  })

  it('conduz o inimigo até o jogador por trás de um obstáculo', () => {
    const mapa = ARENAS[1].mapa
    const j = jogadorEm(1.5, 2.5)
    let inimigos = [galinha(1, 5.5, 2.5)]
    const rotas = rotasAte(j, mapa)
    let dano = 0
    for (let passo = 0; passo < 360 && dano === 0; passo++) {
      const mov = moverInimigos(inimigos, j, DIFICULDADES.normal, 0.05, passo * 50, mapa, rotas)
      inimigos = mov.inimigos
      dano = mov.dano
      expect(ehParede(inimigos[0].x, inimigos[0].y, mapa)).toBe(false)
    }
    expect(dano).toBeGreaterThan(0)
  })
})

describe('tipos de inimigo', () => {
  const comuns: TipoInimigo[] = ['galinha', 'galo', 'pintinho', 'peru', 'cuspidor', 'ovo']

  it('tem stats coerentes para cada papel', () => {
    for (const t of [...comuns, ...CHEFES]) {
      const s = STATS_INIMIGO[t]
      expect(s.vida).toBeGreaterThan(0)
      expect(s.vel).toBeGreaterThan(0)
      expect(s.dano).toBeGreaterThan(0)
      expect(s.pontos).toBeGreaterThan(0)
      expect(s.escala).toBeGreaterThan(0)
    }
    const { pintinho, peru, galinha } = STATS_INIMIGO
    expect(pintinho.vel).toBeGreaterThan(galinha.vel)
    expect(pintinho.vida).toBeLessThan(galinha.vida)
    expect(pintinho.escala).toBeLessThan(galinha.escala)
    expect(peru.vida).toBeGreaterThan(galinha.vida * 2)
    expect(peru.vel).toBeLessThan(galinha.vel)
    expect(peru.dano).toBeGreaterThan(galinha.dano)
  })

  it('tem pelo menos 3 chefes, todos mais fortes que o peru', () => {
    expect(CHEFES.length).toBeGreaterThanOrEqual(3)
    for (const c of CHEFES) {
      expect(ehChefe(c)).toBe(true)
      expect(STATS_INIMIGO[c].vida).toBeGreaterThan(STATS_INIMIGO.peru.vida)
      expect(pontosAbate(c, DIFICULDADES.normal)).toBeGreaterThan(pontosAbate('peru', DIFICULDADES.normal))
    }
    expect(ehChefe('galinha')).toBe(false)
    expect(ehChefe('chefe')).toBe(true)
  })
})

describe('cuspidor', () => {
  const cfg = DIFICULDADES.normal

  it('recua quando o jogador chega perto', () => {
    const c = inimigo('cuspidor', 1, 3.5, 1.5)
    const { inimigos } = moverInimigos([c], jogadorEm(1.5, 1.5), cfg, 0.5, 0)
    expect(inimigos[0].x).toBeGreaterThan(c.x)
  })

  it('fica parado à distância e dispara um ovo na direção do jogador', () => {
    const c = inimigo('cuspidor', 1, 6.5, 1.5)
    const r = moverInimigos([c], jogadorEm(1.5, 1.5), cfg, 0.5, 1000)
    expect(r.inimigos[0].x).toBeCloseTo(c.x, 5)
    expect(r.disparos).toHaveLength(1)
    expect(r.disparos[0].vx).toBeLessThan(0)
    expect(r.disparos[0].tipo).toBe('cuspidor')
    expect(r.dano).toBe(0)
    const r2 = moverInimigos(r.inimigos, jogadorEm(1.5, 1.5), cfg, 0.016, 1100)
    expect(r2.disparos).toHaveLength(0)
  })

  it('não dispara sem linha de visão', () => {
    const mapa = ARENAS[1].mapa
    const c = inimigo('cuspidor', 1, 5.5, 2.5)
    const r = moverInimigos([c], jogadorEm(1.5, 2.5), cfg, 0.016, 1000, mapa)
    expect(r.disparos).toHaveLength(0)
  })
})

describe('avancarProjeteis', () => {
  const ovo = (x: number, y: number, vx: number, vy: number): Projetil => ({ x, y, vx, vy, dano: 7, de: 1, tipo: 'cuspidor' })

  it('some ao bater na parede', () => {
    const r = avancarProjeteis([ovo(1.5, 1.5, 0, -6)], jogadorEm(8.5, 8.5), 1)
    expect(r.projeteis).toHaveLength(0)
    expect(r.dano).toBe(0)
  })

  it('fere o jogador ao acertar e some', () => {
    const r = avancarProjeteis([ovo(4.5, 1.5, -6, 0)], jogadorEm(1.5, 1.5), 1)
    expect(r.projeteis).toHaveLength(0)
    expect(r.dano).toBe(7)
  })

  it('segue voando quando não acerta nada', () => {
    const r = avancarProjeteis([ovo(8.5, 1.5, -1, 0)], jogadorEm(1.5, 1.5), 0.5)
    expect(r.projeteis).toHaveLength(1)
    expect(r.projeteis[0].x).toBeCloseTo(8, 5)
    expect(r.dano).toBe(0)
  })
})

describe('ovo', () => {
  it('rola até o jogador, explode em área e some', () => {
    const cfg = DIFICULDADES.normal
    const j = jogadorEm(1.5, 1.5)
    let inimigos = [inimigo('ovo', 1, 4.5, 1.5)]
    let dano = 0
    let explosoes = 0
    for (let passo = 0; passo < 200 && inimigos.length > 0; passo++) {
      const r = moverInimigos(inimigos, j, cfg, 0.05, passo * 50)
      inimigos = r.inimigos
      dano += r.dano
      explosoes += r.explosoes.length
    }
    expect(inimigos).toHaveLength(0)
    expect(explosoes).toBe(1)
    expect(dano).toBe(Math.round(cfg.danoInimigo * STATS_INIMIGO.ovo.dano))
  })
})

describe('chefes', () => {
  const cfg = DIFICULDADES.normal

  it('galinhaMae invoca pintinhos de tempos em tempos', () => {
    const j = jogadorEm(1.5, 1.5)
    const r1 = moverInimigos([inimigo('galinhaMae', 5, 10.5, 8.5)], j, cfg, 0.016, 0)
    expect(r1.invocados).toHaveLength(0)
    const r2 = moverInimigos(r1.inimigos, j, cfg, 0.016, 20000)
    expect(r2.invocados.length).toBeGreaterThan(0)
    for (const p of r2.invocados) {
      expect(p.tipo).toBe('pintinho')
      expect(p.vidaMax).toBe(p.vida)
      expect(p.id).toBeGreaterThan(5)
      expect(ehParede(p.x, p.y)).toBe(false)
    }
    expect(new Set(r2.invocados.map(p => p.id)).size).toBe(r2.invocados.length)
    const r3 = moverInimigos(r2.inimigos, j, cfg, 0.016, 20100)
    expect(r3.invocados).toHaveLength(0)
  })

  it('peruBlindado atira rajada de ovos', () => {
    const r = moverInimigos([inimigo('peruBlindado', 1, 7.5, 1.5)], jogadorEm(1.5, 1.5), cfg, 0.016, 1000)
    expect(r.disparos.length).toBeGreaterThanOrEqual(3)
    expect(r.disparos.every(d => d.tipo === 'peruBlindado')).toBe(true)
  })

  it('galoGigante dá investida mais rápida que o passo normal', () => {
    const j = jogadorEm(1.5, 1.5)
    const passoNormal = moverInimigos([inimigo('galoGigante', 1, 8.5, 1.5, { proximaInvestidaEm: Infinity })], j, cfg, 0.1, 1000)
    const investida = moverInimigos([inimigo('galoGigante', 1, 8.5, 1.5)], j, cfg, 0.1, 1000)
    expect(8.5 - investida.inimigos[0].x).toBeGreaterThan((8.5 - passoNormal.inimigos[0].x) * 2)
  })
})

describe('andares', () => {
  it('tem pelo menos 4 andares com mapas diferentes', () => {
    expect(ANDARES.length).toBeGreaterThanOrEqual(4)
    expect(new Set(ANDARES.map(a => JSON.stringify(a.mapa))).size).toBe(ANDARES.length)
    for (const a of ANDARES) expect(a.elenco.length).toBeGreaterThan(0)
  })

  it.each(ANDARES)('andar $nome tem borda fechada, início livre e é conexo', ({ mapa }) => {
    const alt = mapa.length
    const larg = mapa[0].length
    expect(mapa.every(l => l.length === larg)).toBe(true)
    for (let x = 0; x < larg; x++) expect(mapa[0][x] !== 0 && mapa[alt - 1][x] !== 0).toBe(true)
    for (let y = 0; y < alt; y++) expect(mapa[y][0] !== 0 && mapa[y][larg - 1] !== 0).toBe(true)
    expect(ehParede(INICIO.x, INICIO.y, mapa)).toBe(false)
    const rotas = rotasAte(jogadorEm(INICIO.x, INICIO.y), mapa)
    expect(rotas.size).toBe(mapa.flat().filter(c => c === 0).length)
  })

  it('libera inimigos novos aos poucos', () => {
    const vistos = new Set<TipoInimigo>(ANDARES[0].elenco)
    for (const a of ANDARES.slice(1)) {
      expect(a.elenco.some(t => !vistos.has(t))).toBe(true)
      a.elenco.forEach(t => vistos.add(t))
    }
    expect(ANDARES[0].elenco).not.toContain('peru')
    for (const t of ['pintinho', 'peru', 'cuspidor', 'ovo'] as TipoInimigo[]) expect(vistos.has(t)).toBe(true)
  })
})

describe('faseDaOnda', () => {
  it('avança o andar a cada 4 ondas e põe chefe na última', () => {
    expect(faseDaOnda(1)).toMatchObject({ andar: 0, ondaNoAndar: 1, ondasNoAndar: 4, temChefe: false })
    expect(faseDaOnda(1).tipoChefe).toBeUndefined()
    expect(faseDaOnda(4)).toMatchObject({ andar: 0, ondaNoAndar: 4, temChefe: true })
    expect(faseDaOnda(5)).toMatchObject({ andar: 1, ondaNoAndar: 1, temChefe: false })
    expect(faseDaOnda(5).arena).toBe(ANDARES[1])
  })

  it('gira os chefes entre andares', () => {
    const chefes = [4, 8, 12].map(o => faseDaOnda(o).tipoChefe)
    expect(new Set(chefes).size).toBe(3)
  })

  it('volta ao primeiro andar mais difícil depois do último', () => {
    const volta = ANDARES.length * 4
    const f = faseDaOnda(volta + 1)
    expect(f.andar).toBe(0)
    expect(f.arena).toBe(ANDARES[0])
    expect(f.multDificuldade).toBeGreaterThan(faseDaOnda(1).multDificuldade)
  })
})

describe('mira vertical e inimigos fora da altura dos olhos', () => {
  it('inclinar limita o olhar para cima e para baixo', () => {
    const j = jogadorEm(2, 2)
    expect(inclinar(j, 10).pitch).toBe(PITCH_MAX)
    expect(inclinar(j, -10).pitch).toBe(-PITCH_MAX)
    expect(inclinar(inclinar(j, 0.1), 0.1).pitch).toBeCloseTo(0.2)
  })

  it('andar mantém a inclinação', () => {
    expect(andar({ ...jogadorEm(2, 2), pitch: 0.3 }, 0.1, 0).pitch).toBe(0.3)
  })

  it('rato rasteiro só é atingido olhando para baixo', () => {
    const rato = inimigo('rato', 1, 4, 2)
    expect(atirar(jogadorEm(2, 2), [rato]).acertou).toBeNull()
    expect(atirar({ ...jogadorEm(2, 2), pitch: -0.2 }, [rato]).acertou).toBe(1)
  })

  it('urubu no alto só é atingido olhando para cima', () => {
    const urubu = inimigo('urubu', 1, 5, 2)
    expect(altitude(urubu)).toBeGreaterThan(0.9)
    expect(atirar(jogadorEm(2, 2), [urubu]).acertou).toBeNull()
    expect(atirar({ ...jogadorEm(2, 2), pitch: 0.25 }, [urubu]).acertou).toBe(1)
  })

  it('olhar para cima demais erra a galinha no chão', () => {
    expect(atirar({ ...jogadorEm(2, 2), pitch: 0.5 }, [galinha(1, 5, 2)]).acertou).toBeNull()
    expect(atirar(jogadorEm(2, 2), [galinha(1, 5, 2)]).acertou).toBe(1)
  })

  it('urubu desce em rasante para bicar e não bica lá do alto', () => {
    const cfg = DIFICULDADES.normal
    const mapa = ANDARES.find(a => a.ceu)!.mapa
    const j = jogadorEm(3, 3)
    const alto = moverInimigos([inimigo('urubu', 1, 3.4, 3)], j, cfg, 0.016, 1000, mapa)
    expect(alto.dano).toBe(0)
    expect(altitude(alto.inimigos[0])).toBeLessThan(altitude(inimigo('urubu', 1, 3.4, 3)))
    let us = [inimigo('urubu', 1, 3.4, 3)]
    let dano = 0
    for (let t = 0; t < 120; t++) {
      const r = moverInimigos(us, j, cfg, 0.05, 1000 + t * 50, mapa)
      us = r.inimigos
      dano += r.dano
    }
    expect(dano).toBeGreaterThan(0)
  })

  it('mapas abertos têm céu e trazem os voadores', () => {
    const abertos = ANDARES.filter(a => a.ceu)
    expect(abertos.length).toBeGreaterThanOrEqual(2)
    for (const a of abertos) expect(a.mapa[0].length * a.mapa.length).toBeGreaterThan(16 * 12)
    for (const a of ANDARES) if (a.elenco.includes('urubu')) expect(a.ceu).toBeTruthy()
    expect(ANDARES.some(a => a.elenco.includes('rato'))).toBe(true)
  })
})

describe('drops aleatórios no chão', () => {
  const mapa = [
    [1, 1, 1, 1, 1, 1, 1],
    [1, 0, 0, 0, 0, 0, 1],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 0, 0, 0, 0, 0, 1],
    [1, 1, 1, 1, 1, 1, 1],
  ]
  const jogador = { x: 1.5, y: 1.5, ang: 0, vida: 100 }
  const seq = (...vals: number[]) => { let i = 0; return () => vals[i++ % vals.length] }
  it('sorteia célula livre, longe do jogador e sem item em cima', () => {
    for (let k = 0; k < 50; k++) {
      const d = sortearDropNoChao(mapa, jogador, [{ x: 5.5, y: 3.5 }], Math.random)
      expect(d).not.toBeNull()
      expect(mapa[Math.floor(d!.y)][Math.floor(d!.x)]).toBe(0)
      expect(Math.hypot(d!.x - jogador.x, d!.y - jogador.y)).toBeGreaterThanOrEqual(3)
      expect(Math.floor(d!.x) === 5 && Math.floor(d!.y) === 3).toBe(false)
    }
  })
  it('arma pesa mais que coxinha; sorteio repetível com a mesma semente', () => {
    expect(sortearDropNoChao(mapa, jogador, [], seq(0, 0.1, 0.1))!.tipo).not.toBe('cura')
    expect(sortearDropNoChao(mapa, jogador, [], seq(0, 0.9, 0.1))!.tipo).toBe('cura')
    expect(sortearDropNoChao(mapa, jogador, [], seq(0, 0.1, 0.99))!.tipo).toBe('escada')
    expect(sortearDropNoChao(mapa, jogador, [], seq(0.3, 0.2, 0.5))).toEqual(sortearDropNoChao(mapa, jogador, [], seq(0.3, 0.2, 0.5)))
  })
  it('sem lugar livre e longe, não solta', () => {
    expect(sortearDropNoChao([[1, 1, 1], [1, 0, 1], [1, 1, 1]], jogador, [], Math.random)).toBeNull()
  })
  it('solta no intervalo e respeita o teto no chão', () => {
    const cfg = { intervaloMinMs: 18_000, intervaloMaxMs: 28_000, maxNoChao: 3 }
    expect(devoSoltarDrop(10_000, 0, 0, cfg, 0)).toBe(false)
    expect(devoSoltarDrop(18_000, 0, 0, cfg, 0)).toBe(true)
    expect(devoSoltarDrop(27_999, 0, 0, cfg, 1)).toBe(false)
    expect(devoSoltarDrop(28_000, 0, 0, cfg, 1)).toBe(true)
    expect(devoSoltarDrop(60_000, 0, 3, cfg, 0)).toBe(false)
  })
})

describe('piscar vermelho no acerto', () => {
  it('forte no acerto e some até o fim do piscar', () => {
    expect(intensidadeAcerto(1140, 1000)).toBeCloseTo(1)
    expect(intensidadeAcerto(1140, 1070)).toBeCloseTo(0.5)
    expect(intensidadeAcerto(1140, 1140)).toBe(0)
    expect(intensidadeAcerto(undefined, 1000)).toBe(0)
  })
})

describe('posicaoDoDrop', () => {
  const mapa = [
    [1, 1, 1, 1, 1],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1],
  ]
  const j = { x: 1.5, y: 1.5, ang: 0, vida: 100 }
  it('bicho longe: o item cai onde ele morreu', () => {
    expect(posicaoDoDrop(j, { x: 3.4, y: 2.4 }, mapa)).toEqual({ x: 3.4, y: 2.4 })
  })
  it('bicho no pé: o item é empurrado para fora do raio de coleta, na direção do bicho', () => {
    const p = posicaoDoDrop(j, { x: 1.8, y: 1.5 }, mapa)
    expect(Math.hypot(p.x - j.x, p.y - j.y)).toBeCloseTo(DIST_DROP_ABATE)
    expect(p.y).toBeCloseTo(1.5)
    expect(p.x).toBeGreaterThan(j.x)
  })
  it('sem espaço para empurrar (parede), fica onde o bicho morreu', () => {
    expect(posicaoDoDrop({ ...j, x: 3.5, y: 1.5 }, { x: 3.7, y: 1.5 }, mapa)).toEqual({ x: 3.7, y: 1.5 })
  })
})

describe('bônus do celular', () => {
  it('multiplica os pontos por 1,5 no celular e mantém o PC', () => {
    const normal = DIFICULDADES.normal
    expect(comBonusCelular(normal, false)).toBe(normal)
    expect(comBonusCelular(normal, true).multPontos).toBe(normal.multPontos * BONUS_CELULAR)
    expect(BONUS_CELULAR).toBe(1.5)
  })
  it('os pontos continuam inteiros com o bônus', () => {
    const cfg = comBonusCelular(DIFICULDADES.facil, true)
    for (const tipo of Object.keys(STATS_INIMIGO) as (keyof typeof STATS_INIMIGO)[])
      expect(Number.isInteger(pontosAbate(tipo, cfg))).toBe(true)
    expect(Number.isInteger(bonusOnda(3, cfg))).toBe(true)
  })
})

describe('velhinha corcunda', () => {
  const cfg = DIFICULDADES.normal

  it('é chefe e aparece no 2º andar; os outros chefes seguem nos andares seguintes', () => {
    expect(ehChefe('velhinha')).toBe(true)
    expect(faseDaOnda(4).tipoChefe).toBe('galoGigante')
    expect(faseDaOnda(8).tipoChefe).toBe('velhinha')
    const depois = [12, 16].map(o => faseDaOnda(o).tipoChefe)
    expect(depois).toEqual(['galinhaMae', 'peruBlindado'])
    expect(STATS_INIMIGO.velhinha.nome).toBe('Velhinha Corcunda')
  })

  it('anda devagar, mas bate de bengala de mais longe que a bicada', () => {
    expect(STATS_INIMIGO.velhinha.vel).toBeLessThan(STATS_INIMIGO.galinha.vel)
    const j = jogadorEm(1.5, 1.5)
    const velha = moverInimigos([inimigo('velhinha', 1, 2.5, 1.5)], j, cfg, 0.016, 1000)
    expect(velha.dano).toBeGreaterThan(0)
    expect(velha.inimigos[0].ultimoAtaqueEm).toBe(1000)
    const galinhaLonge = moverInimigos([galinha(1, 2.5, 1.5)], j, cfg, 0.016, 1000)
    expect(galinhaLonge.dano).toBe(0)
  })

  it('não bate de bengala de muito longe', () => {
    const r = moverInimigos([inimigo('velhinha', 1, 4, 1.5)], jogadorEm(1.5, 1.5), cfg, 0.016, 1000)
    expect(r.dano).toBe(0)
  })
})
