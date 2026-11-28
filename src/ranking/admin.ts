import { limparNome } from './nome'
import type { LinhaRanking } from './ranking'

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
