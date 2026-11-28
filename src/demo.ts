import type { Midia } from './midia/tipos'

/** `?demo=1` só em dev: duas fotos geradas (formas coloridas) e um bipe, sem Firestore. */
export const modoDemo = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')

export function midiaDemo(): Midia {
  return {
    fotos: [
      { id: 'demo-a', tipo: 'comum', dataUrl: fotoGerada('#f59e0b', '#7c2d12', 'circulo') },
      { id: 'demo-b', tipo: 'chefe', dataUrl: fotoGerada('#22c55e', '#14532d', 'quadrado') },
    ],
    audios: [{ id: 'demo-bipe', nome: 'Bipe', segundos: 0.4, dataUrl: bipeWav() }],
  }
}

function fotoGerada(fundo: string, forma: string, tipo: 'circulo' | 'quadrado'): string {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = fundo
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = forma
  if (tipo === 'circulo') { g.beginPath(); g.arc(128, 128, 70, 0, Math.PI * 2); g.fill() }
  else g.fillRect(64, 64, 128, 128)
  g.fillStyle = '#fff'
  g.fillRect(96, 100, 20, 20)
  g.fillRect(140, 100, 20, 20)
  g.fillRect(96, 160, 64, 12)
  return c.toDataURL('image/jpeg', 0.8)
}

function bipeWav(): string {
  const sr = 8000
  const n = Math.round(sr * 0.4)
  const buf = new DataView(new ArrayBuffer(44 + n * 2))
  const txt = (o: number, s: string) => { for (let k = 0; k < s.length; k++) buf.setUint8(o + k, s.charCodeAt(k)) }
  txt(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ')
  buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true)
  buf.setUint32(24, sr, true); buf.setUint32(28, sr * 2, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true)
  txt(36, 'data'); buf.setUint32(40, n * 2, true)
  for (let k = 0; k < n; k++) buf.setInt16(44 + k * 2, Math.sin((2 * Math.PI * 660 * k) / sr) * 9000 * Math.exp(-k / n * 3), true)
  let bin = ''
  const bytes = new Uint8Array(buf.buffer)
  for (const b of bytes) bin += String.fromCharCode(b)
  return 'data:audio/wav;base64,' + btoa(bin)
}
