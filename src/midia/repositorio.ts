import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp } from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'
import { MIDIA_VAZIA, type AudioMidia, type FotoMidia, type Midia, type TipoFoto } from './tipos'

export const COL_FOTOS = 'midia_fotos'
export const COL_AUDIOS = 'midia_audios'

let cache: Promise<Midia> | null = null

/** Lê as duas coleções uma vez e guarda. `recarregar` vale depois de editar na config. */
export function carregarMidia(recarregar = false): Promise<Midia> {
  if (!firebaseConfigurado) return Promise.resolve(MIDIA_VAZIA)
  if (!cache || recarregar) {
    cache = buscar().catch(err => {
      console.error('Falha ao carregar mídia:', err)
      cache = null
      return MIDIA_VAZIA
    })
  }
  return cache
}

async function buscar(): Promise<Midia> {
  const db = obterDb()
  const [fs, as] = await Promise.all([getDocs(collection(db, COL_FOTOS)), getDocs(collection(db, COL_AUDIOS))])
  const fotos: FotoMidia[] = []
  for (const d of fs.docs) {
    const v = d.data()
    if (typeof v.dataUrl !== 'string') continue
    fotos.push({ id: d.id, dataUrl: v.dataUrl, tipo: v.tipo === 'chefe' ? 'chefe' : 'comum' })
  }
  const audios: AudioMidia[] = []
  for (const d of as.docs) {
    const v = d.data()
    if (typeof v.dataUrl !== 'string') continue
    audios.push({ id: d.id, dataUrl: v.dataUrl, nome: typeof v.nome === 'string' ? v.nome : 'Áudio', segundos: Number(v.segundos) || 0 })
  }
  return { fotos, audios }
}

export async function salvarFoto(dataUrl: string, tipo: TipoFoto): Promise<string> {
  return (await addDoc(collection(obterDb(), COL_FOTOS), { dataUrl, tipo, criadoEm: serverTimestamp() })).id
}

export async function salvarAudio(dataUrl: string, nome: string, segundos: number): Promise<string> {
  return (await addDoc(collection(obterDb(), COL_AUDIOS), { dataUrl, nome, segundos, criadoEm: serverTimestamp() })).id
}

export async function apagarFoto(id: string): Promise<void> {
  await deleteDoc(doc(obterDb(), COL_FOTOS, id))
}

export async function apagarAudio(id: string): Promise<void> {
  await deleteDoc(doc(obterDb(), COL_AUDIOS, id))
}
