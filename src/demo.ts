import type { Midia } from './midia/tipos'
import type { ConfigsMonstros } from './midia/monstros'

/**
 * `?demo=1` (ou `#/config?demo=1`) só em dev: fotos geradas (formas coloridas) e bipes, sem Firestore.
 * Na config, pula o login e não grava nada.
 */
export const modoDemo = import.meta.env.DEV
  && (new URLSearchParams(location.search).has('demo') || /[?&]demo=1\b/.test(location.hash))

export function midiaDemo(): Midia {
  return {
    fotos: [
      { id: 'demo-a', tipo: 'comum', dataUrl: fotoGerada('#f59e0b', '#7c2d12', 'circulo') },
      { id: 'demo-b', tipo: 'chefe', dataUrl: fotoGerada('#22c55e', '#14532d', 'quadrado') },
      { id: 'demo-galinha', tipo: 'comum', dataUrl: fotoGerada('#a855f7', '#3b0764', 'triangulo') },
    ],
    audios: [
      { id: 'demo-bipe', nome: 'Bipe', segundos: 0.4, dataUrl: bipeWav(660, 660, 0.4) },
      { id: 'demo-loop', nome: 'Bipe duplo (vivo)', segundos: 0.3, dataUrl: bipeWav(880, 990, 0.3) },
      { id: 'demo-morte', nome: 'Bipe caindo (morte)', segundos: 0.6, dataUrl: bipeWav(700, 180, 0.6) },
    ],
  }
}

/** A galinha tem foto, som de vivo (a cada 2 s) e som de morte próprios. Cuspidor e peru blindado atiram foto. */
export function monstrosDemo(): ConfigsMonstros {
  return {
    galinha: { fotoId: 'demo-galinha', somVivoId: 'demo-loop', intervaloSeg: 2, somMorteId: 'demo-morte' },
    cuspidor: { fotoId: null, somVivoId: null, intervaloSeg: 3, somMorteId: null, projetilFotoId: 'demo-a' },
    peruBlindado: { fotoId: null, somVivoId: null, intervaloSeg: 3, somMorteId: null, projetilFotoId: 'demo-a' },
  }
}

function fotoGerada(fundo: string, forma: string, tipo: 'circulo' | 'quadrado' | 'triangulo'): string {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = fundo
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = forma
  if (tipo === 'circulo') { g.beginPath(); g.arc(128, 128, 70, 0, Math.PI * 2); g.fill() }
  else if (tipo === 'triangulo') { g.beginPath(); g.moveTo(128, 40); g.lineTo(220, 210); g.lineTo(36, 210); g.closePath(); g.fill() }
  else g.fillRect(64, 64, 128, 128)
  g.fillStyle = '#fff'
  g.fillRect(96, 100, 20, 20)
  g.fillRect(140, 100, 20, 20)
  g.fillRect(96, 160, 64, 12)
  return c.toDataURL('image/jpeg', 0.8)
}

/** Tom senoidal que desliza de `f0` a `f1` Hz, com decaimento. */
function bipeWav(f0: number, f1: number, segundos: number): string {
  const sr = 8000
  const n = Math.round(sr * segundos)
  const buf = new DataView(new ArrayBuffer(44 + n * 2))
  const txt = (o: number, s: string) => { for (let k = 0; k < s.length; k++) buf.setUint8(o + k, s.charCodeAt(k)) }
  txt(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ')
  buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true)
  buf.setUint32(24, sr, true); buf.setUint32(28, sr * 2, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true)
  txt(36, 'data'); buf.setUint32(40, n * 2, true)
  let fase = 0
  for (let k = 0; k < n; k++) {
    fase += (2 * Math.PI * (f0 + (f1 - f0) * (k / n))) / sr
    buf.setInt16(44 + k * 2, Math.sin(fase) * 9000 * Math.exp(-k / n * 3), true)
  }
  let bin = ''
  const bytes = new Uint8Array(buf.buffer)
  for (const b of bytes) bin += String.fromCharCode(b)
  return 'data:audio/wav;base64,' + btoa(bin)
}
