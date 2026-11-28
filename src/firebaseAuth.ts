import { getAuth, signInAnonymously, type Auth } from 'firebase/auth'
import { obterApp } from './firebase'

// Fora do firebase.ts para o Auth ficar no próprio chunk: só a config e o "Salvar no ranking" carregam.
let auth: Auth | null = null

export function obterAuth(): Auth {
  auth ??= getAuth(obterApp())
  return auth
}

/** Uid já logado neste navegador (Google ou anônimo), sem logar ninguém. */
export async function uidAtual(): Promise<string | null> {
  const a = obterAuth()
  await a.authStateReady()
  return a.currentUser?.uid ?? null
}

/** Uid para gravar no ranking. Quem já entrou com Google segue com ele; senão, login anônimo. */
export async function uidParaRanking(): Promise<string> {
  const atual = await uidAtual()
  if (atual) return atual
  return (await signInAnonymously(obterAuth())).user.uid
}
