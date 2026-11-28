import {
  addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocFromServer, getDocs, getDocsFromServer, limit, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where, writeBatch, type Timestamp,
} from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'
import { modoDemo } from '../demo'
import { chaveDoNome } from './nome'
import { LIMITE_ADMIN, type RankingAdmin } from './admin'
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
          dificuldade: dificuldade(v.dificuldade),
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

const LOTE = 400
const data = (v: unknown) => (v && typeof (v as Timestamp).toDate === 'function' ? (v as Timestamp).toDate() : null)
const dificuldade = (v: unknown) => (DIFICULDADES_VALIDAS.includes(v as never) ? (v as LinhaRanking['dificuldade']) : 'normal')

/** Do servidor: o painel do dono não pode mostrar cache velho. */
function rankingAdminFirestore(): RankingAdmin {
  const db = obterDb
  /** Apaga a coleção inteira em lotes de 400. */
  const apagarTudo = async (nome: string, aoApagar: (n: number) => void) => {
    for (;;) {
      const snap = await getDocsFromServer(query(collection(db(), nome), limit(LOTE)))
      if (snap.empty) return
      const lote = writeBatch(db())
      snap.docs.forEach(d => lote.delete(d.ref))
      await lote.commit()
      aoApagar(snap.size)
    }
  }
  return {
    async listar() {
      const snap = await getDocsFromServer(query(collection(db(), COL_RANKING), orderBy('pontos', 'desc'), limit(LIMITE_ADMIN + 1)))
      const linhas = snap.docs.slice(0, LIMITE_ADMIN).map(d => {
        const v = d.data()
        return {
          id: d.id, nome: String(v.nome ?? ''), pontos: Number(v.pontos) || 0,
          andar: Number(v.andar) || 1, onda: Number(v.onda) || 1, dificuldade: dificuldade(v.dificuldade), criadoEm: data(v.criadoEm),
        }
      })
      return { linhas, mais: snap.size > LIMITE_ADMIN }
    },
    editar: (id, { nome, pontos }) => updateDoc(doc(db(), COL_RANKING, id), { nome, pontos }),
    apagar: id => deleteDoc(doc(db(), COL_RANKING, id)),
    async zerar(liberarNomes, progresso) {
      const total = (await getCountFromServer(collection(db(), COL_RANKING))).data().count
      let feitos = 0
      progresso(0, total)
      await apagarTudo(COL_RANKING, n => { feitos += n; progresso(feitos, Math.max(total, feitos)) })
      if (liberarNomes) await apagarTudo(COL_NOMES, () => {})
    },
    async nomes() {
      const snap = await getDocsFromServer(collection(db(), COL_NOMES))
      return snap.docs.map(d => ({ chave: d.id, nome: String(d.data().nome ?? d.id), criadoEm: data(d.data().criadoEm) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    },
    liberarNome: chave => deleteDoc(doc(db(), COL_NOMES, chave)),
    // uid "admin": a regra deixa só o dono gravar assim, sem passar pela reserva do nome.
    adicionar: async e => {
      await addDoc(collection(db(), COL_RANKING), { ...e, uid: 'admin', chave: chaveDoNome(e.nome), criadoEm: serverTimestamp() })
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

// Demo: um uid por aba e "Galo Doido" já reservado por outro, para ver o conflito.
const memoria = modoDemo
  ? criarRankingMemoria(DEMO, { uid: `demo-${Math.random().toString(36).slice(2, 10)}`, nomes: { 'galo-doido': 'demo-outro', 'tio-da-granja': 'demo-tio', pintinho: 'demo-pinto' } })
  : null

/** null: sem Firebase (e fora do demo), o ranking some da tela. */
export const ranking: Ranking | null = memoria ?? (firebaseConfigurado ? rankingFirestore() : null)
export const rankingAdmin: RankingAdmin | null = memoria?.admin ?? (firebaseConfigurado ? rankingAdminFirestore() : null)
