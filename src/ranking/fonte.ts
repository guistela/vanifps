import {
  collection, deleteDoc, doc, getCountFromServer, getDoc, getDocFromServer, getDocs, getDocsFromServer, limit, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where, writeBatch, type DocumentData, type Timestamp,
} from 'firebase/firestore'
import { firebaseConfigurado, obterDb } from '../firebase'
import { modoDemo } from '../demo'
import { chaveDoNome } from './nome'
import { LIMITE_ADMIN, type RankingAdmin } from './admin'
import { criarRankingMemoria, situacaoDoNome, TOP_RANKING, type EntradaRanking, type LinhaRanking, type Ranking } from './ranking'
import { melhorPorJogador, planoDeJuntar, posicaoEntre } from './unico'

const COL_RANKING = 'ranking'
const COL_NOMES = 'nomes'

// Auth só carrega quando alguém mexe no nome do ranking (chunk próprio).
const auth = () => import('../firebaseAuth')

const codigo = (err: unknown) => (err as { code?: string } | null)?.code ?? ''
const DIFICULDADES_VALIDAS = ['facil', 'normal', 'dificil'] as const
/** Partidas lidas para achar os 10 primeiros jogadores: docs antigos repetem o mesmo nome. */
const BUSCA_TOP = 60

const paraLinha = (id: string, v: DocumentData): LinhaRanking | null => {
  if (typeof v.nome !== 'string' || typeof v.pontos !== 'number') return null
  return {
    id, nome: v.nome, pontos: v.pontos, chave: typeof v.chave === 'string' ? v.chave : null,
    andar: Number(v.andar) || 1, onda: Number(v.onda) || 1, dificuldade: dificuldade(v.dificuldade),
  }
}

function rankingFirestore(): Ranking {
  const col = () => collection(obterDb(), COL_RANKING)
  const maiores = async () => {
    const snap = await getDocs(query(col(), orderBy('pontos', 'desc'), limit(BUSCA_TOP)))
    return snap.docs.flatMap(d => paraLinha(d.id, d.data()) ?? [])
  }
  /**
   * Lugar entre jogadores distintos dos BUSCA_TOP maiores. Abaixo deles, conta partidas no servidor:
   * aproximado, porque docs antigos repetidos ainda contam como gente na frente.
   */
  const posicao = async (chave: string, pontos: number) => {
    try {
      const linhas = await maiores()
      const p = posicaoEntre(linhas, chave, pontos, linhas.length >= BUSCA_TOP)
      if (p !== null) return p
      return (await getCountFromServer(query(col(), where('pontos', '>', pontos)))).data().count + 1
    } catch {
      return null
    }
  }
  return {
    async top() {
      return melhorPorJogador(await maiores()).slice(0, TOP_RANKING)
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
      // Um doc por jogador. A regra só deixa trocar por pontuação maior.
      const meu = doc(col(), chave)
      const recorde = async () => {
        const atual = await getDocFromServer(meu)
        return atual.exists() ? Number(atual.data().pontos) || 0 : null
      }
      const antes = await recorde()
      if (antes !== null && antes >= e.pontos) return { tipo: 'recordeMantido', recorde: antes }
      try {
        await setDoc(meu, { ...e, uid, chave, criadoEm: serverTimestamp() })
      } catch (err) {
        // Outra aba deste aparelho gravou um recorde maior no meio.
        const agora = codigo(err) === 'permission-denied' ? await recorde() : null
        if (agora !== null && agora >= e.pontos) return { tipo: 'recordeMantido', recorde: agora }
        throw err
      }
      return { tipo: 'salvo', posicao: await posicao(chave, e.pontos) }
    },
  }
}

const LOTE = 400
const data = (v: unknown) => (v && typeof (v as Timestamp).toDate === 'function' ? (v as Timestamp).toDate() : null)
const dificuldade = (v: unknown) => (DIFICULDADES_VALIDAS.includes(v as never) ? (v as LinhaRanking['dificuldade']) : 'normal')

const linhaAdmin = (id: string, v: DocumentData) => ({
  id, nome: String(v.nome ?? ''), pontos: Number(v.pontos) || 0, chave: typeof v.chave === 'string' ? v.chave : null,
  andar: Number(v.andar) || 1, onda: Number(v.onda) || 1, dificuldade: dificuldade(v.dificuldade), criadoEm: data(v.criadoEm),
  uid: typeof v.uid === 'string' ? v.uid : 'admin', criadoEmBruto: v.criadoEm as unknown,
})
const inteiro = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.floor(v)))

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
      const linhas = snap.docs.slice(0, LIMITE_ADMIN).map(d => linhaAdmin(d.id, d.data()))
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
    async adicionar(e) {
      const chave = chaveDoNome(e.nome)
      if (!chave) throw new Error('Nome sem letra nem número.')
      const ref = doc(db(), COL_RANKING, chave)
      const atual = await getDocFromServer(ref)
      if (atual.exists() && (Number(atual.data().pontos) || 0) >= e.pontos) return false
      await setDoc(ref, { ...e, uid: 'admin', chave, criadoEm: serverTimestamp() })
      return true
    },
    async juntarDuplicados(progresso) {
      const snap = await getDocsFromServer(collection(db(), COL_RANKING))
      const { gravar, apagar } = planoDeJuntar(snap.docs.map(d => linhaAdmin(d.id, d.data())))
      // Grava antes de apagar: se parar no meio, nenhum recorde some.
      const ops = [
        ...gravar.map(({ chave, de }) => (b: ReturnType<typeof writeBatch>) => b.set(doc(db(), COL_RANKING, chave), {
          nome: de.nome, pontos: inteiro(de.pontos, 0, 10_000_000), andar: inteiro(de.andar, 1, 999), onda: inteiro(de.onda, 1, 99),
          dificuldade: de.dificuldade, uid: de.uid, chave,
          criadoEm: de.criadoEm ? de.criadoEmBruto : serverTimestamp(),
        })),
        ...apagar.map(id => (b: ReturnType<typeof writeBatch>) => b.delete(doc(db(), COL_RANKING, id))),
      ]
      progresso(0, ops.length)
      for (let k = 0; k < ops.length; k += LOTE) {
        const lote = writeBatch(db())
        ops.slice(k, k + LOTE).forEach(op => op(lote))
        await lote.commit()
        progresso(Math.min(k + LOTE, ops.length), ops.length)
      }
    },
  }
}

// Com partidas repetidas do mesmo nome, como os docs antigos: o top mostra cada um uma vez.
const DEMO: EntradaRanking[] = [
  { nome: 'Vani Caçadora', pontos: 48_250, andar: 4, onda: 3, dificuldade: 'dificil' },
  { nome: 'Vani Caçadora', pontos: 12_300, andar: 2, onda: 1, dificuldade: 'normal' },
  { nome: 'Nome Bem Comprido Xx', pontos: 900_000, andar: 10, onda: 2, dificuldade: 'dificil' },
  { nome: 'galo doido', pontos: 15_000, andar: 2, onda: 3, dificuldade: 'normal' },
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
