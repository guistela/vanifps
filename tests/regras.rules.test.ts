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

const pontuacao = (extra: Record<string, unknown> = {}) => ({
  nome: 'Vani', pontos: 1200, andar: 2, onda: 3, dificuldade: 'normal', criadoEm: serverTimestamp(), ...extra,
})

describe('ranking', () => {
  it('qualquer um lê', async () => {
    await assertSucceeds(getDocs(collection(anonimo(), 'ranking')))
  })
  it('qualquer um cria pontuação válida', async () => {
    await assertSucceeds(addDoc(collection(anonimo(), 'ranking'), pontuacao()))
    await assertSucceeds(addDoc(collection(outro(), 'ranking'), pontuacao({ nome: 'x'.repeat(20), dificuldade: 'dificil', pontos: 0 })))
    await assertSucceeds(addDoc(collection(anonimo(), 'ranking'), pontuacao({ pontos: 10_000_000, andar: 999, onda: 99, dificuldade: 'facil' })))
  })
  it('recusa campo a mais ou a menos', async () => {
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ extra: 1 })))
    const { onda: _, ...semOnda } = pontuacao()
    await assertFails(addDoc(collection(anonimo(), 'ranking'), semOnda))
  })
  it('recusa nome longo ou vazio', async () => {
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ nome: 'x'.repeat(21) })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ nome: '' })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ nome: 7 })))
  })
  it('recusa números fora dos limites ou quebrados', async () => {
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ pontos: -1 })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ pontos: 10_000_001 })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ pontos: 1.5 })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ andar: 0 })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ onda: 100 })))
  })
  it('recusa dificuldade desconhecida e data do cliente', async () => {
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ dificuldade: 'insano' })))
    await assertFails(addDoc(collection(anonimo(), 'ranking'), pontuacao({ criadoEm: new Date(0) })))
  })
  it('sem update nem delete, nem do dono', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'ranking/r1'), { nome: 'Vani', pontos: 10, andar: 1, onda: 1, dificuldade: 'normal' })
    })
    await assertFails(updateDoc(doc(anonimo(), 'ranking/r1'), { pontos: 999 }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { pontos: 999 }))
    await assertFails(deleteDoc(doc(anonimo(), 'ranking/r1')))
    await assertFails(deleteDoc(doc(dono(), 'ranking/r1')))
  })
})

describe('resto do banco', () => {
  it('nega tudo', async () => {
    await assertFails(getDocs(collection(anonimo(), 'qualquer')))
    await assertFails(setDoc(doc(dono(), 'qualquer/x'), { a: 1 }))
  })
})
