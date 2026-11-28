import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'
import { STATS_INIMIGO, type TipoInimigo } from '../jogo/cacadaLogica'

export const COL_MONSTROS = 'monstros'

export type IntervaloSeg = 2 | 3
export interface ConfigMonstro {
  fotoId: string | null; somVivoId: string | null; intervaloSeg: IntervaloSeg; somMorteId: string | null
  /** Só para quem atira (`TIPOS_ATIRADORES`). Ausente em docs antigos: projétil padrão. */
  projetilFotoId?: string | null
}
export type ConfigsMonstros = Partial<Record<TipoInimigo, ConfigMonstro>>

export const CONFIG_VAZIA: ConfigMonstro = { fotoId: null, somVivoId: null, intervaloSeg: 3, somMorteId: null }

const TIPOS = new Set(Object.keys(STATS_INIMIGO))
const idOuNulo = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

let cache: Promise<ConfigsMonstros> | null = null

/** Lê a coleção uma vez e guarda, como `carregarMidia`. */
export function carregarMonstros(recarregar = false): Promise<ConfigsMonstros> {
  if (!firebaseConfigurado) return Promise.resolve({})
  if (!cache || recarregar) {
    cache = buscar().catch(err => {
      console.error('Falha ao carregar monstros:', err)
      cache = null
      return {}
    })
  }
  return cache
}

async function buscar(): Promise<ConfigsMonstros> {
  const snap = await getDocs(collection(obterDb(), COL_MONSTROS))
  const saida: ConfigsMonstros = {}
  for (const d of snap.docs) {
    if (!TIPOS.has(d.id)) continue
    const v = d.data()
    saida[d.id as TipoInimigo] = {
      fotoId: idOuNulo(v.fotoId),
      somVivoId: idOuNulo(v.somVivoId),
      intervaloSeg: v.intervaloSeg === 2 ? 2 : 3,
      somMorteId: idOuNulo(v.somMorteId),
      projetilFotoId: idOuNulo(v.projetilFotoId),
    }
  }
  return saida
}

export async function salvarMonstro(tipo: TipoInimigo, cfg: ConfigMonstro): Promise<void> {
  await setDoc(doc(obterDb(), COL_MONSTROS, tipo), {
    fotoId: cfg.fotoId, somVivoId: cfg.somVivoId, intervaloSeg: cfg.intervaloSeg, somMorteId: cfg.somMorteId,
    projetilFotoId: cfg.projetilFotoId ?? null,
    atualizadoEm: serverTimestamp(),
  })
}

export async function limparMonstro(tipo: TipoInimigo): Promise<void> {
  await deleteDoc(doc(obterDb(), COL_MONSTROS, tipo))
}

/** Tipos que apontam para esta mídia em qualquer item. */
export function monstrosQueUsam(midiaId: string, configs: ConfigsMonstros): TipoInimigo[] {
  return (Object.entries(configs) as [TipoInimigo, ConfigMonstro | undefined][])
    .filter(([, c]) => c && (c.fotoId === midiaId || c.somVivoId === midiaId || c.somMorteId === midiaId || c.projetilFotoId === midiaId))
    .map(([t]) => t)
}

/** A mesma config sem nenhuma referência a esta mídia. */
export function semMidia(cfg: ConfigMonstro, midiaId: string): ConfigMonstro {
  const limpa = (v: string | null) => (v === midiaId ? null : v)
  const saida = { ...cfg, fotoId: limpa(cfg.fotoId), somVivoId: limpa(cfg.somVivoId), somMorteId: limpa(cfg.somMorteId) }
  if (cfg.projetilFotoId !== undefined) saida.projetilFotoId = limpa(cfg.projetilFotoId)
  return saida
}
