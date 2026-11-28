// Arsenal da Caçada Insana: cada arma com a própria munição, troca livre e o
// soco-inglês infinito para poupar bala. Puro e imutável.

export type Arma = 'soco' | 'pulso' | 'dispersor' | 'metralhadora' | 'escada'

export interface DefArma {
  nome: string
  /** Rótulo curto do HUD. */
  sigla: string
  dano: number
  alcance: number
  /** Meia largura do alvo para a mira automática. */
  raio: number
  intervalo: number
  /** Munição que uma caixa entrega. */
  pacote: number
  max: number
}

export const ARMAS: Record<Arma, DefArma> = {
  soco: { nome: 'Soco-inglês', sigla: 'SOCO', dano: 2, alcance: 1.25, raio: 0.65, intervalo: 390, pacote: 0, max: 0 },
  pulso: { nome: 'Pistola de pulso', sigla: 'PIST', dano: 2, alcance: 16, raio: 0.4, intervalo: 250, pacote: 12, max: 60 },
  dispersor: { nome: 'Dispersor', sigla: 'DISP', dano: 5, alcance: 5, raio: 0.7, intervalo: 560, pacote: 6, max: 30 },
  metralhadora: { nome: 'Metralhadora', sigla: 'METR', dano: 1, alcance: 12, raio: 0.45, intervalo: 95, pacote: 40, max: 160 },
  // Não é hitscan: a escada voa (cacadaEscadas). Alcance e raio aqui só pintam a mira.
  escada: { nome: 'Lança-escadas', sigla: 'ESCA', dano: 4, alcance: 12, raio: 0.35, intervalo: 650, pacote: 8, max: 40 },
}

export const ORDEM_ARMAS: Arma[] = ['soco', 'pulso', 'dispersor', 'metralhadora', 'escada']

export interface Arsenal {
  atual: Arma
  municao: Record<Arma, number>
}

export function criarArsenal(): Arsenal {
  return { atual: 'soco', municao: { soco: 0, pulso: 0, dispersor: 0, metralhadora: 0, escada: 0 } }
}

export function podeUsar(a: Arsenal, arma: Arma): boolean {
  return arma === 'soco' || a.municao[arma] > 0
}

export function trocar(a: Arsenal, arma: Arma): Arsenal {
  return podeUsar(a, arma) && a.atual !== arma ? { ...a, atual: arma } : a
}

/** Um disparo da arma na mão. Acabou a munição, o soco assume. */
export function gastar(a: Arsenal): Arsenal {
  if (a.atual === 'soco') return a
  const resta = Math.max(0, a.municao[a.atual] - 1)
  return { atual: resta === 0 ? 'soco' : a.atual, municao: { ...a.municao, [a.atual]: resta } }
}

/** Caixa de arma: arma nova vai para a mão; arma que já tinha só ganha munição. */
export function coletar(a: Arsenal, arma: Exclude<Arma, 'soco'>): Arsenal {
  const nova = a.municao[arma] === 0
  const municao = { ...a.municao, [arma]: Math.min(ARMAS[arma].max, a.municao[arma] + ARMAS[arma].pacote) }
  return { atual: nova ? arma : a.atual, municao }
}

export function cheia(a: Arsenal, arma: Exclude<Arma, 'soco'>): boolean {
  return a.municao[arma] >= ARMAS[arma].max
}

export function proximaArma(a: Arsenal, direcao: 1 | -1): Arsenal {
  const n = ORDEM_ARMAS.length
  let i = ORDEM_ARMAS.indexOf(a.atual)
  for (let k = 0; k < n; k++) {
    i = (i + direcao + n) % n
    if (podeUsar(a, ORDEM_ARMAS[i])) return { ...a, atual: ORDEM_ARMAS[i] }
  }
  return a
}
