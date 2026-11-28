import { ehChefe, type TipoInimigo } from './cacadaLogica'

export interface FotoEscolhivel { id: string; tipo?: 'comum' | 'chefe' }

/**
 * Foto fixa por inimigo: o mesmo id sempre cai na mesma foto, quadro após quadro.
 * Chefe prefere as fotos 'chefe'; sem nenhuma, usa as comuns. Bicho comum nunca usa
 * foto de chefe enquanto houver comum.
 */
export function fotoDoInimigo(id: number, tipo: TipoInimigo, fotos: readonly FotoEscolhivel[]): string | null {
  if (fotos.length === 0) return null
  const chefes = fotos.filter(f => f.tipo === 'chefe')
  const comuns = fotos.filter(f => f.tipo !== 'chefe')
  const grupo = ehChefe(tipo) ? (chefes.length ? chefes : comuns) : (comuns.length ? comuns : chefes)
  const n = grupo.length
  return grupo[((Math.trunc(id) % n) + n) % n].id
}

/** Índice estável de clipe por inimigo (mesma regra do módulo). */
export function indiceDoClipe(id: number, total: number): number | null {
  if (total <= 0) return null
  return ((Math.trunc(id) % total) + total) % total
}
