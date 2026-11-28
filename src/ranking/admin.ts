import { chaveDoNome, limparNome } from './nome'
import type { EntradaRanking, LinhaRanking } from './ranking'
import type { NivelDificuldade } from '../jogo/cacadaLogica'

/** Quantas linhas a aba Ranking da config mostra. */
export const LIMITE_ADMIN = 200
export const PONTOS_MAX = 10_000_000

export interface LinhaAdmin extends LinhaRanking { criadoEm: Date | null }
export interface NomeReservado { chave: string; nome: string; criadoEm: Date | null }

/** Só o dono do jogo usa. Quem barra de verdade é o firestore.rules. */
export interface RankingAdmin {
  /** `mais`: há linhas além de LIMITE_ADMIN. */
  listar: () => Promise<{ linhas: LinhaAdmin[]; mais: boolean }>
  editar: (id: string, dados: { nome: string; pontos: number }) => Promise<void>
  apagar: (id: string) => Promise<void>
  /** Apaga todo o ranking (e os nomes, se pedir). `progresso` recebe quantos já foram. */
  zerar: (liberarNomes: boolean, progresso: (feitos: number, total: number) => void) => Promise<void>
  nomes: () => Promise<NomeReservado[]>
  liberarNome: (chave: string) => Promise<void>
  /**
   * Repõe uma pontuação perdida em ranking/{chave}. Não reserva o nome.
   * false: o jogador já tem recorde maior ou igual, nada mudou.
   */
  adicionar: (e: EntradaRanking) => Promise<boolean>
  /** Deixa uma linha por chave em ranking/{chave} (a de mais pontos) e apaga as outras. */
  juntarDuplicados: (progresso: (feitos: number, total: number) => void) => Promise<void>
}

export type Edicao = { ok: true; nome: string; pontos: number } | { ok: false; erro: string }

/** Pontos aceitam "1.250.000". Mesmo teto da regra de update. */
export function validarEdicao(nomeTexto: string, pontosTexto: string): Edicao {
  const nome = limparNome(nomeTexto)
  if (!nome) return { ok: false, erro: 'Digite um nome.' }
  const limpo = pontosTexto.trim().replace(/\./g, '')
  if (!/^\d+$/.test(limpo)) return { ok: false, erro: 'Pontos: só número inteiro.' }
  const pontos = Number(limpo)
  if (pontos > PONTOS_MAX) return { ok: false, erro: 'Pontos: máximo de 10.000.000.' }
  return { ok: true, nome, pontos }
}

export type NovaPontuacao = { ok: true; entrada: EntradaRanking } | { ok: false; erro: string }

const inteiro = (t: string) => {
  const limpo = t.trim().replace(/\./g, '')
  return /^\d+$/.test(limpo) ? Number(limpo) : null
}

/** Mesmos tetos da regra de create do ranking. */
export function validarNovaPontuacao(c: { nome: string; pontos: string; andar: string; onda: string; dificuldade: string }): NovaPontuacao {
  const nome = limparNome(c.nome)
  if (!nome || !chaveDoNome(nome)) return { ok: false, erro: 'Digite um nome com letra ou número.' }
  const pontos = inteiro(c.pontos)
  if (pontos === null || pontos > PONTOS_MAX) return { ok: false, erro: 'Pontos: inteiro até 10.000.000.' }
  const andar = inteiro(c.andar)
  if (andar === null || andar < 1 || andar > 999) return { ok: false, erro: 'Andar: de 1 a 999.' }
  const onda = inteiro(c.onda)
  if (onda === null || onda < 1 || onda > 99) return { ok: false, erro: 'Onda: de 1 a 99.' }
  if (!['facil', 'normal', 'dificil'].includes(c.dificuldade)) return { ok: false, erro: 'Escolha a dificuldade.' }
  return { ok: true, entrada: { nome, pontos, andar, onda, dificuldade: c.dificuldade as NivelDificuldade } }
}
