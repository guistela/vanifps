import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'

export const COL_EFEITOS = 'efeitos'
const DOC_ARRANCA_OLHO = 'arrancaOlho'

/** Som da biblioteca que troca o efeito padrão. null: som sintetizado. */
export interface ConfigEfeitos { arrancaOlho: string | null }
export const EFEITOS_PADRAO: ConfigEfeitos = { arrancaOlho: null }

export function somDoEfeito(v: { somId?: unknown } | undefined): string | null {
  return typeof v?.somId === 'string' && v.somId ? v.somId : null
}

let cache: Promise<ConfigEfeitos> | null = null

export function carregarEfeitos(recarregar = false): Promise<ConfigEfeitos> {
  if (!firebaseConfigurado) return Promise.resolve(EFEITOS_PADRAO)
  if (!cache || recarregar) {
    cache = getDoc(doc(obterDb(), COL_EFEITOS, DOC_ARRANCA_OLHO))
      .then(snap => ({ arrancaOlho: somDoEfeito(snap.data()) }))
      .catch(err => {
        console.error('Falha ao carregar efeitos:', err)
        cache = null
        return EFEITOS_PADRAO
      })
  }
  return cache
}

/** null apaga o doc: volta ao som padrão. */
export async function salvarSomArrancaOlho(somId: string | null): Promise<void> {
  const ref = doc(obterDb(), COL_EFEITOS, DOC_ARRANCA_OLHO)
  if (somId === null) await deleteDoc(ref)
  else await setDoc(ref, { somId, atualizadoEm: serverTimestamp() })
}
