import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'

const DONO = 'guilhermestela.guilherme@gmail.com'
let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-vanifps',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  })
})
afterAll(async () => { await env.cleanup() })
beforeEach(async () => { await env.clearFirestore() })

const dono = () => env.authenticatedContext('dono', { email: DONO, email_verified: true }).firestore()
const naoVerificado = () => env.authenticatedContext('dono2', { email: DONO, email_verified: false }).firestore()
const outro = () => env.authenticatedContext('outro', { email: 'outra@pessoa.dev', email_verified: true }).firestore()
const anonimo = () => env.unauthenticatedContext().firestore()

const foto = (extra: Record<string, unknown> = {}) => ({ dataUrl: 'data:image/jpeg;base64,AAAA', tipo: 'comum', criadoEm: serverTimestamp(), ...extra })
const audio = (extra: Record<string, unknown> = {}) => ({ dataUrl: 'data:audio/webm;base64,AAAA', nome: 'Oi', segundos: 2, criadoEm: serverTimestamp(), ...extra })

describe('midia_fotos', () => {
  it('qualquer um lê', async () => {
    await assertSucceeds(getDocs(collection(anonimo(), 'midia_fotos')))
  })
  it('dono cria foto válida', async () => {
    await assertSucceeds(addDoc(collection(dono(), 'midia_fotos'), foto()))
    await assertSucceeds(addDoc(collection(dono(), 'midia_fotos'), foto({ tipo: 'chefe' })))
  })
  it('recusa quem não é dono ou não verificou o e-mail', async () => {
    await assertFails(addDoc(collection(anonimo(), 'midia_fotos'), foto()))
    await assertFails(addDoc(collection(outro(), 'midia_fotos'), foto()))
    await assertFails(addDoc(collection(naoVerificado(), 'midia_fotos'), foto()))
  })
  it('recusa formato inválido', async () => {
    await assertFails(addDoc(collection(dono(), 'midia_fotos'), foto({ tipo: 'outro' })))
    await assertFails(addDoc(collection(dono(), 'midia_fotos'), foto({ dataUrl: 'data:audio/webm;base64,AAAA' })))
    await assertFails(addDoc(collection(dono(), 'midia_fotos'), foto({ dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(100_000) })))
    await assertFails(addDoc(collection(dono(), 'midia_fotos'), foto({ extra: 1 })))
    await assertFails(addDoc(collection(dono(), 'midia_fotos'), { dataUrl: 'data:image/jpeg;base64,AAAA', tipo: 'comum' }))
  })
  it('sem update; delete só do dono', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'midia_fotos/f1'), { dataUrl: 'data:image/jpeg;base64,AAAA', tipo: 'comum' })
    })
    await assertFails(updateDoc(doc(dono(), 'midia_fotos/f1'), { tipo: 'chefe' }))
    await assertFails(deleteDoc(doc(outro(), 'midia_fotos/f1')))
    await assertSucceeds(deleteDoc(doc(dono(), 'midia_fotos/f1')))
  })
})

describe('midia_audios', () => {
  it('dono cria áudio válido, perto do teto', async () => {
    await assertSucceeds(addDoc(collection(dono(), 'midia_audios'), audio({ dataUrl: 'data:audio/mp4;base64,' + 'A'.repeat(899_000) })))
  })
  it('recusa formato inválido', async () => {
    await assertFails(addDoc(collection(dono(), 'midia_audios'), audio({ dataUrl: 'data:image/png;base64,AAAA' })))
    await assertFails(addDoc(collection(dono(), 'midia_audios'), audio({ segundos: 'dois' })))
    await assertFails(addDoc(collection(dono(), 'midia_audios'), audio({ segundos: 60 })))
    await assertFails(addDoc(collection(dono(), 'midia_audios'), audio({ nome: 3 })))
  })
  it('recusa quem não é dono', async () => {
    await assertFails(addDoc(collection(outro(), 'midia_audios'), audio()))
  })
})

const monstro = (extra: Record<string, unknown> = {}) => ({
  fotoId: 'f1', somVivoId: null, intervaloSeg: 2, somMorteId: 'a1', atualizadoEm: serverTimestamp(), ...extra,
})

describe('monstros', () => {
  it('qualquer um lê', async () => {
    await assertSucceeds(getDocs(collection(anonimo(), 'monstros')))
  })
  it('dono grava, atualiza e apaga um tipo conhecido', async () => {
    await assertSucceeds(setDoc(doc(dono(), 'monstros/galo'), monstro()))
    await assertSucceeds(setDoc(doc(dono(), 'monstros/galo'), monstro({ fotoId: null, intervaloSeg: 3 })))
    await assertSucceeds(setDoc(doc(dono(), 'monstros/peruBlindado'), monstro()))
    await assertSucceeds(deleteDoc(doc(dono(), 'monstros/galo')))
  })
  it('recusa quem não é dono', async () => {
    await assertFails(setDoc(doc(outro(), 'monstros/galo'), monstro()))
    await assertFails(setDoc(doc(anonimo(), 'monstros/galo'), monstro()))
    await assertFails(setDoc(doc(naoVerificado(), 'monstros/galo'), monstro()))
  })
  it('recusa tipo desconhecido', async () => {
    await assertFails(setDoc(doc(dono(), 'monstros/dragao'), monstro()))
  })
  it('recusa formato inválido', async () => {
    await assertFails(setDoc(doc(dono(), 'monstros/galo'), monstro({ intervaloSeg: 5 })))
    await assertFails(setDoc(doc(dono(), 'monstros/galo'), monstro({ intervaloSeg: '2' })))
    await assertFails(setDoc(doc(dono(), 'monstros/galo'), monstro({ fotoId: 3 })))
    await assertFails(setDoc(doc(dono(), 'monstros/galo'), monstro({ somVivoId: 'x'.repeat(65) })))
    await assertFails(setDoc(doc(dono(), 'monstros/galo'), monstro({ extra: 1 })))
    await assertFails(setDoc(doc(dono(), 'monstros/galo'), { fotoId: null, somVivoId: null, intervaloSeg: 2, somMorteId: null }))
  })
})

describe('resto do banco', () => {
  it('nega tudo', async () => {
    await assertFails(getDocs(collection(anonimo(), 'qualquer')))
    await assertFails(setDoc(doc(dono(), 'qualquer/x'), { a: 1 }))
  })
})
