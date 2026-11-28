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
    await assertSucceeds(setDoc(doc(dono(), 'monstros/velhinha'), monstro()))
    await assertSucceeds(deleteDoc(doc(dono(), 'monstros/galo')))
  })
  it('imagem do projétil é opcional: string curta ou null', async () => {
    await assertSucceeds(setDoc(doc(dono(), 'monstros/cuspidor'), monstro({ projetilFotoId: 'foto1' })))
    await assertSucceeds(setDoc(doc(dono(), 'monstros/cuspidor'), monstro({ projetilFotoId: null })))
    await assertSucceeds(setDoc(doc(dono(), 'monstros/cuspidor'), monstro()))
    await assertFails(setDoc(doc(dono(), 'monstros/cuspidor'), monstro({ projetilFotoId: 'x'.repeat(65) })))
    await assertFails(setDoc(doc(dono(), 'monstros/cuspidor'), monstro({ projetilFotoId: '' })))
    await assertFails(setDoc(doc(dono(), 'monstros/cuspidor'), monstro({ projetilFotoId: 7 })))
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

const jogador = () => env.authenticatedContext('jog1').firestore()
const jogador2 = () => env.authenticatedContext('jog2').firestore()
const reserva = (uid: string, extra: Record<string, unknown> = {}) => ({ uid, nome: 'Vani', criadoEm: serverTimestamp(), ...extra })
const pontuacao = (extra: Record<string, unknown> = {}) => ({
  nome: 'Vani', pontos: 1200, andar: 2, onda: 3, dificuldade: 'normal', uid: 'jog1', chave: 'vani', criadoEm: serverTimestamp(), ...extra,
})
const reservarVani = () => env.withSecurityRulesDisabled(async ctx => {
  await setDoc(doc(ctx.firestore(), 'nomes/vani'), { uid: 'jog1', nome: 'Vani' })
})

describe('nomes', () => {
  it('qualquer um lê', async () => {
    await assertSucceeds(getDocs(collection(anonimo(), 'nomes')))
  })
  it('logado reserva nome livre no próprio uid', async () => {
    await assertSucceeds(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1')))
  })
  it('segundo aparelho não pega nome já reservado', async () => {
    await assertSucceeds(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1')))
    await assertFails(setDoc(doc(jogador2(), 'nomes/vani'), reserva('jog2')))
  })
  it('recusa sem login, uid alheio, chave fora do padrão e formato inválido', async () => {
    await assertFails(setDoc(doc(anonimo(), 'nomes/vani'), reserva('jog1')))
    await assertFails(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog2')))
    await assertFails(setDoc(doc(jogador(), 'nomes/Vani'), reserva('jog1')))
    await assertFails(setDoc(doc(jogador(), 'nomes/' + 'a'.repeat(41)), reserva('jog1')))
    await assertFails(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1', { nome: 'x'.repeat(21) })))
    await assertFails(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1', { nome: '' })))
    await assertFails(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1', { extra: 1 })))
    await assertFails(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1', { criadoEm: new Date(0) })))
  })
  it('sem update; delete só do dono do jogo', async () => {
    await reservarVani()
    await assertFails(updateDoc(doc(jogador(), 'nomes/vani'), { nome: 'Outra' }))
    await assertFails(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1')))
    await assertFails(updateDoc(doc(dono(), 'nomes/vani'), { nome: 'Outra' }))
    await assertFails(deleteDoc(doc(jogador(), 'nomes/vani')))
    await assertFails(deleteDoc(doc(outro(), 'nomes/vani')))
    await assertFails(deleteDoc(doc(naoVerificado(), 'nomes/vani')))
    await assertSucceeds(deleteDoc(doc(dono(), 'nomes/vani')))
  })
})

describe('ranking', () => {
  it('um doc por jogador: update só com pontuação maior', async () => {
    await reservarVani()
    await assertSucceeds(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 500 })))
    await assertSucceeds(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 900 })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 800 })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 900 })))
    await assertFails(updateDoc(doc(jogador(), 'ranking/vani'), { pontos: 9999 }))
  })
  it('id do doc tem que ser a chave', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(jogador(), 'ranking/outra'), pontuacao()))
    await assertFails(addDoc(collection(jogador(), 'ranking'), pontuacao()))
    await assertFails(addDoc(collection(dono(), 'ranking'), pontuacao({ uid: 'admin' })))
  })
  it('não mexe no recorde de outro jogador', async () => {
    await reservarVani()
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'ranking/vani'), { ...pontuacao({ pontos: 100 }), criadoEm: new Date(0) })
    })
    await assertFails(setDoc(doc(jogador2(), 'ranking/vani'), pontuacao({ uid: 'jog2', pontos: 999 })))
    await assertFails(setDoc(doc(jogador2(), 'ranking/vani'), pontuacao({ pontos: 999 })))
  })
  it('dono do nome passa por cima de doc admin com pontuação maior', async () => {
    await reservarVani()
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'ranking/vani'), { ...pontuacao({ uid: 'admin', pontos: 700 }), criadoEm: new Date(0) })
    })
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 600 })))
    await assertSucceeds(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 800 })))
  })
  it('dono do jogo junta duplicados: grava ranking/{chave} com qualquer uid e data antiga, e apaga os antigos', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'ranking/velho1'), { nome: 'Vani', pontos: 900, andar: 3, onda: 2, dificuldade: 'normal', uid: 'jog1', chave: 'vani' })
      await setDoc(doc(ctx.firestore(), 'ranking/vani'), { ...pontuacao({ pontos: 100 }), criadoEm: new Date(0) })
    })
    await assertSucceeds(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ pontos: 900, uid: 'jog1', criadoEm: new Date(1000) })))
    await assertSucceeds(setDoc(doc(dono(), 'ranking/gui'), pontuacao({ nome: 'Gui', chave: 'gui', uid: 'jog9', criadoEm: new Date(1000) })))
    await assertSucceeds(deleteDoc(doc(dono(), 'ranking/velho1')))
    await assertFails(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ chave: 'gui' })))
    await assertFails(setDoc(doc(naoVerificado(), 'ranking/vani'), pontuacao({ pontos: 5 })))
  })
  it('qualquer um lê, inclusive docs antigos sem uid', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'ranking/velho'), { nome: 'Vani', pontos: 10, andar: 1, onda: 1, dificuldade: 'normal' })
    })
    await assertSucceeds(getDocs(collection(anonimo(), 'ranking')))
  })
  it('dono reserva o nome e grava pontuação válida', async () => {
    await assertSucceeds(setDoc(doc(jogador(), 'nomes/vani'), reserva('jog1')))
    await assertSucceeds(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ nome: 'x'.repeat(20), dificuldade: 'dificil', pontos: 0 })))
    await assertSucceeds(setDoc(doc(jogador(), 'ranking/vani'), pontuacao()))
    await assertSucceeds(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 10_000_000, andar: 999, onda: 99, dificuldade: 'facil' })))
  })
  it('recusa nome reservado por outro uid', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(jogador2(), 'ranking/vani'), pontuacao({ uid: 'jog2' })))
    await assertFails(setDoc(doc(jogador2(), 'ranking/vani'), pontuacao()))
  })
  it('recusa nome sem reserva', async () => {
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao()))
  })
  it('recusa sem login', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(anonimo(), 'ranking/vani'), pontuacao()))
  })
  it('recusa campo a mais ou a menos, e chave fora do padrão', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ extra: 1 })))
    const { onda: _, ...semOnda } = pontuacao()
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), semOnda))
    const { uid: _u, chave: _c, ...semDono } = pontuacao()
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), semDono))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ chave: 'Vani' })))
  })
  it('recusa nome longo ou vazio', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ nome: 'x'.repeat(21) })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ nome: '' })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ nome: 7 })))
  })
  it('recusa números fora dos limites ou quebrados', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: -1 })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 10_000_001 })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ pontos: 1.5 })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ andar: 0 })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ onda: 100 })))
  })
  it('recusa dificuldade desconhecida e data do cliente', async () => {
    await reservarVani()
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ dificuldade: 'insano' })))
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ criadoEm: new Date(0) })))
  })
  const gravarR1 = () => env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'ranking/r1'), { nome: 'Vani', pontos: 10, andar: 1, onda: 1, dificuldade: 'normal', uid: 'jog1', chave: 'vani' })
  })
  it('quem não é dono do jogo não edita nem apaga, nem o autor', async () => {
    await gravarR1()
    await assertFails(updateDoc(doc(jogador(), 'ranking/r1'), { pontos: 999 }))
    await assertFails(updateDoc(doc(outro(), 'ranking/r1'), { pontos: 999 }))
    await assertFails(updateDoc(doc(naoVerificado(), 'ranking/r1'), { pontos: 999 }))
    await assertFails(deleteDoc(doc(jogador(), 'ranking/r1')))
    await assertFails(deleteDoc(doc(outro(), 'ranking/r1')))
    await assertFails(deleteDoc(doc(anonimo(), 'ranking/r1')))
  })
  it('dono do jogo edita nome e pontos', async () => {
    await gravarR1()
    await assertSucceeds(updateDoc(doc(dono(), 'ranking/r1'), { nome: 'Vani Nova', pontos: 999 }))
    await assertSucceeds(updateDoc(doc(dono(), 'ranking/r1'), { pontos: 0 }))
    await assertSucceeds(updateDoc(doc(dono(), 'ranking/r1'), { nome: 'x'.repeat(20), pontos: 10_000_000 }))
  })
  it('dono do jogo não mexe em outro campo nem sai dos limites', async () => {
    await gravarR1()
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { uid: 'dono' }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { andar: 5 }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { pontos: 5, chave: 'outra' }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { nome: '' }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { nome: 'x'.repeat(21) }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { pontos: -1 }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { pontos: 10_000_001 }))
    await assertFails(updateDoc(doc(dono(), 'ranking/r1'), { pontos: 1.5 }))
  })
  it('dono do jogo apaga', async () => {
    await gravarR1()
    await assertSucceeds(deleteDoc(doc(dono(), 'ranking/r1')))
  })
  it('dono do jogo repõe pontuação com uid admin, sem reservar o nome', async () => {
    await assertSucceeds(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ uid: 'admin', pontos: 800_000 })))
    await reservarVani()
    await assertSucceeds(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ uid: 'admin' })))
  })
  it('gravar como dono do jogo segue os tetos e pede o dono verificado', async () => {
    await assertFails(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ uid: 'admin', pontos: 10_000_001 })))
    await assertFails(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ uid: 'admin', extra: 1 })))
    await assertFails(setDoc(doc(dono(), 'ranking/vani'), pontuacao({ uid: '' })))
    await assertFails(setDoc(doc(naoVerificado(), 'ranking/vani'), pontuacao({ uid: 'admin' })))
  })
  it('quem não é dono do jogo não grava com uid admin', async () => {
    await assertFails(setDoc(doc(jogador(), 'ranking/vani'), pontuacao({ uid: 'admin' })))
    await assertFails(setDoc(doc(outro(), 'ranking/vani'), pontuacao({ uid: 'admin' })))
    const falsoAdmin = env.authenticatedContext('admin').firestore()
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'nomes/vani'), { uid: 'admin', nome: 'Vani' }) })
    await assertFails(setDoc(doc(falsoAdmin, 'ranking/vani'), pontuacao({ uid: 'admin' })))
  })
})

describe('efeitos', () => {
  const efeito = (extra: Record<string, unknown> = {}) => ({ somId: 'a1', atualizadoEm: serverTimestamp(), ...extra })
  it('qualquer um lê', async () => {
    await assertSucceeds(getDocs(collection(anonimo(), 'efeitos')))
  })
  it('dono grava, limpa e apaga o som do arranca-olho', async () => {
    await assertSucceeds(setDoc(doc(dono(), 'efeitos/arrancaOlho'), efeito()))
    await assertSucceeds(setDoc(doc(dono(), 'efeitos/arrancaOlho'), efeito({ somId: null })))
    await assertSucceeds(deleteDoc(doc(dono(), 'efeitos/arrancaOlho')))
  })
  it('recusa quem não é dono', async () => {
    await assertFails(setDoc(doc(outro(), 'efeitos/arrancaOlho'), efeito()))
    await assertFails(setDoc(doc(anonimo(), 'efeitos/arrancaOlho'), efeito()))
    await assertFails(setDoc(doc(naoVerificado(), 'efeitos/arrancaOlho'), efeito()))
  })
  it('recusa efeito desconhecido e formato inválido', async () => {
    await assertFails(setDoc(doc(dono(), 'efeitos/explosao'), efeito()))
    await assertFails(setDoc(doc(dono(), 'efeitos/arrancaOlho'), efeito({ somId: 'x'.repeat(65) })))
    await assertFails(setDoc(doc(dono(), 'efeitos/arrancaOlho'), efeito({ somId: 5 })))
    await assertFails(setDoc(doc(dono(), 'efeitos/arrancaOlho'), efeito({ extra: 1 })))
    await assertFails(setDoc(doc(dono(), 'efeitos/arrancaOlho'), efeito({ atualizadoEm: new Date(0) })))
    await assertFails(setDoc(doc(dono(), 'efeitos/arrancaOlho'), { somId: 'a1' }))
  })
})

describe('resto do banco', () => {
  it('nega tudo', async () => {
    await assertFails(getDocs(collection(anonimo(), 'qualquer')))
    await assertFails(setDoc(doc(dono(), 'qualquer/x'), { a: 1 }))
  })
})
