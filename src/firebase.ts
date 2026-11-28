import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
}

/** Sem .env o jogo roda com o modelo original e a tela de config avisa. */
export const firebaseConfigurado = Boolean(config.apiKey && config.projectId && config.appId)

// Inicia sob demanda: o modo demo e o jogo sem config nunca tocam no Firebase.
let app: FirebaseApp | null = null
let db: Firestore | null = null
let auth: Auth | null = null

function obterApp(): FirebaseApp {
  if (!firebaseConfigurado) throw new Error('Firebase sem configuração (.env).')
  app ??= initializeApp(config)
  return app
}

export function obterDb(): Firestore {
  db ??= initializeFirestore(obterApp(), {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
  return db
}

export function obterAuth(): Auth {
  auth ??= getAuth(obterApp())
  return auth
}
