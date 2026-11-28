import { addDoc, collection, getCountFromServer, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'
import { modoDemo } from '../demo'
import { criarRankingMemoria, TOP_RANKING, type EntradaRanking, type LinhaRanking, type Ranking } from './ranking'

const COL_RANKING = 'ranking'
const DIFICULDADES_VALIDAS = ['facil', 'normal', 'dificil'] as const

function rankingFirestore(): Ranking {
  const col = () => collection(obterDb(), COL_RANKING)
  return {
    async top() {
      const snap = await getDocs(query(col(), orderBy('pontos', 'desc'), limit(TOP_RANKING)))
      const linhas: LinhaRanking[] = []
      for (const d of snap.docs) {
        const v = d.data()
        if (typeof v.nome !== 'string' || typeof v.pontos !== 'number') continue
        linhas.push({
          id: d.id, nome: v.nome, pontos: v.pontos,
          andar: Number(v.andar) || 1, onda: Number(v.onda) || 1,
          dificuldade: DIFICULDADES_VALIDAS.includes(v.dificuldade) ? v.dificuldade : 'normal',
        })
      }
      return linhas
    },
    async salvar(e: EntradaRanking) {
      await addDoc(col(), { ...e, criadoEm: serverTimestamp() })
      try {
        const acima = await getCountFromServer(query(col(), where('pontos', '>', e.pontos)))
        return acima.data().count + 1
      } catch {
        return null
      }
    },
  }
}

const DEMO: EntradaRanking[] = [
  { nome: 'Vani Caçadora', pontos: 48_250, andar: 4, onda: 3, dificuldade: 'dificil' },
  { nome: 'Galo Doido', pontos: 31_900, andar: 3, onda: 4, dificuldade: 'normal' },
  { nome: 'Tio da Granja', pontos: 22_410, andar: 3, onda: 1, dificuldade: 'normal' },
  { nome: 'Pintinho', pontos: 9_870, andar: 2, onda: 2, dificuldade: 'facil' },
  { nome: 'Nome Bem Comprido Xx', pontos: 1_250_000, andar: 12, onda: 4, dificuldade: 'dificil' },
]

/** null: sem Firebase (e fora do demo), o ranking some da tela. */
export const ranking: Ranking | null = modoDemo
  ? criarRankingMemoria(DEMO)
  : firebaseConfigurado ? rankingFirestore() : null
