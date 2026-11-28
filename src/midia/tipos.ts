export type TipoFoto = 'comum' | 'chefe'

export interface FotoMidia { id: string; dataUrl: string; tipo: TipoFoto }
export interface AudioMidia { id: string; dataUrl: string; nome: string; segundos: number }
export interface Midia { fotos: FotoMidia[]; audios: AudioMidia[] }

export const MIDIA_VAZIA: Midia = { fotos: [], audios: [] }
