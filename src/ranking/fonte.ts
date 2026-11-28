import { addDoc, collection, doc, getCountFromServer, getDoc, getDocFromServer, getDocs, limit, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'
import { modoDemo } from '../demo'
import { chaveDoNome } from './nome'
import { criarRankingMemoria, situacaoDoNome, TOP_RANKING, type EntradaRanking, type LinhaRanking, type Ranking } from './ranking'

const COL_RANKING = 'ranking'
const COL_NOMES = 'nomes'

// Auth só carrega quando alguém mexe no nome do ranking (chunk próprio).
const auth = () => import('../firebaseAuth')

const codigo = (err: unknown) => (err as { code?: string } | null)?.code ?? ''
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
    async donoDoNome(nome) {
      const chave = chaveDoNome(nome)
      if (!chave) return 'livre'
      const snap = await getDoc(doc(obterDb(), COL_NOMES, chave))
      if (!snap.exists()) return 'livre'
      return situacaoDoNome(String(snap.data().uid), await (await auth()).uidAtual())
    },
    async salvar(e: EntradaRanking) {
      const chave = chaveDoNome(e.nome)
      if (!chave) throw new Error('Nome sem letra nem número.')
      const uid = await (await auth()).uidParaRanking()
      const ref = doc(obterDb(), COL_NOMES, chave)
      // Do servidor: o cache local pode não ter visto quem reservou antes.
      const snap = await getDocFromServer(ref)
      if (snap.exists()) {
        if (snap.data().uid !== uid) return { tipo: 'nomeComDono' }
      } else {
        try {
          await setDoc(ref, { uid, nome: e.nome, criadoEm: serverTimestamp() })
        } catch (err) {
          // Outro aparelho reservou entre a leitura e a escrita: a regra nega o update.
          if (['permission-denied', 'already-exists'].includes(codigo(err))) return { tipo: 'nomeComDono' }
          throw err
        }
      }
      await addDoc(col(), { ...e, uid, chave, criadoEm: serverTimestamp() })
      try {
        const acima = await getCountFromServer(query(col(), where('pontos', '>', e.pontos)))
        return { tipo: 'salvo', posicao: acima.data().count + 1 }
      } catch {
        return { tipo: 'salvo', posicao: null }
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
// Demo: um uid por aba e "Galo Doido" já reservado por outro, para ver o conflito.
export const ranking: Ranking | null = modoDemo
  ? criarRankingMemoria(DEMO, { uid: `demo-${Math.random().toString(36).slice(2, 10)}`, nomes: { 'galo-doido': 'demo-outro' } })
  : firebaseConfigurado ? rankingFirestore() : null
