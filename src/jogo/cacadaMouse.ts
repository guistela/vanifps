/** Mira com o ponteiro travado (Pointer Lock): radianos por pixel do mouse. */
const GIRO_POR_PX = 0.0025
const INCL_POR_PX = 0.001
/** Alguns navegadores mandam um salto enorme logo depois de travar o ponteiro. */
export const MOVIMENTO_MAX_PX = 150

const cortar = (v: number) => Math.max(-MOVIMENTO_MAX_PX, Math.min(MOVIMENTO_MAX_PX, v))

export function olharComMouse(movementX: number, movementY: number): { giro: number; incl: number } {
  return { giro: cortar(movementX) * GIRO_POR_PX + 0, incl: -cortar(movementY) * INCL_POR_PX + 0 }
}
