import { AUDIO_MAX_SEGUNDOS, FOTO_QUALIDADE, dimensoesReduzidas } from './limites'

/** Redimensiona para no máximo 256 px e comprime em JPEG. */
export async function comprimirFoto(arquivo: File): Promise<string> {
  const url = URL.createObjectURL(arquivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const { w, h } = dimensoesReduzidas(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')
    if (!g) throw new Error('Canvas indisponível.')
    // Fundo escuro: PNG transparente não vira preto chapado no JPEG.
    g.fillStyle = '#111'
    g.fillRect(0, 0, w, h)
    g.drawImage(img, 0, 0, w, h)
    return c.toDataURL('image/jpeg', FOTO_QUALIDADE)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function blobParaDataUrl(blob: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = () => falha(r.error ?? new Error('Falha ao ler o arquivo.'))
    r.readAsDataURL(blob)
  })
}

/** Duração real pelo decodificador: o webm do MediaRecorder costuma vir sem duração no cabeçalho. */
export async function duracaoAudio(blob: Blob): Promise<number> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return Number.NaN
  const ctx = new Ctx()
  try {
    const b = await ctx.decodeAudioData(await blob.arrayBuffer())
    return b.duration
  } catch {
    return Number.NaN
  } finally {
    void ctx.close()
  }
}

export function tipoGravacao(): string {
  const opcoes = ['audio/webm;codecs=opus', 'audio/mp4']
  return opcoes.find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? ''
}

export interface Gravacao { parar: () => void }

/** Grava do microfone e para sozinho em 20 s. Bitrate baixo: o áudio vai inteiro no Firestore. */
export async function gravarAudio(aoTerminar: (blob: Blob) => void, aoErro: (msg: string) => void): Promise<Gravacao> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mimeType = tipoGravacao()
  const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 })
  const partes: Blob[] = []
  rec.ondataavailable = ev => { if (ev.data.size) partes.push(ev.data) }
  rec.onerror = () => aoErro('Falha na gravação.')
  rec.onstop = () => {
    stream.getTracks().forEach(t => t.stop())
    aoTerminar(new Blob(partes, { type: rec.mimeType || mimeType || 'audio/webm' }))
  }
  rec.start()
  const limite = window.setTimeout(() => { if (rec.state !== 'inactive') rec.stop() }, AUDIO_MAX_SEGUNDOS * 1000)
  return {
    parar: () => {
      window.clearTimeout(limite)
      if (rec.state !== 'inactive') rec.stop()
    },
  }
}
