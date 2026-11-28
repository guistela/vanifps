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

/**
 * Id do doc em `nomes/`: "José  Silva" e "jose silva" são o mesmo dono.
 * Casa com o regex da regra (^[a-z0-9-]{1,40}$). Sem letra nem número, null.
 */
export function chaveDoNome(nome: string): string | null {
  const limpo = limparNome(nome)
  if (!limpo) return null
  const chave = limpo
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ /g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return chave || null
}
