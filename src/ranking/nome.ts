export const NOME_MAX = 20

/**
 * Nome do ranking: sem controle, espaços juntos, até 20 unidades UTF-16.
 * O corte nunca parte um emoji, e o resultado cabe no `size() <= 20` da regra.
 */
export function limparNome(s: string): string | null {
  // \t e \n viram espaço antes de sumirem os outros controles.
  const limpo = s.replace(/[\t\n\r]/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()
  let cortado = ''
  for (const ch of limpo) {
    if (cortado.length + ch.length > NOME_MAX) break
    cortado += ch
  }
  return cortado.trimEnd() || null
}
