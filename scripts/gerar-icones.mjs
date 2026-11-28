// Gera os PNGs do manifest a partir dos SVGs de public/, com Chromium headless.
// Uso: PLAYWRIGHT=/caminho/para/node_modules/playwright node scripts/gerar-icones.mjs
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright')
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const alvos = [
  ['icon.svg', 'icon-192.png', 192],
  ['icon.svg', 'icon-512.png', 512],
  ['icon-maskable.svg', 'icon-512-maskable.png', 512],
]

const browser = await chromium.launch()
const page = await browser.newPage()
for (const [svg, png, tam] of alvos) {
  const fonte = readFileSync(join(raiz, svg), 'utf8')
  await page.setViewportSize({ width: tam, height: tam })
  await page.setContent(`<html><body style="margin:0;background:transparent">${fonte.replace('<svg ', `<svg width="${tam}" height="${tam}" `)}</body></html>`)
  writeFileSync(join(raiz, png), await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: tam, height: tam } }))
  console.log('gerado', png)
}
await browser.close()
