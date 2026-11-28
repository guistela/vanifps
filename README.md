# vanifps

PWA que é só um jogo. É um FPS de raycasting em canvas, cópia da "Caçada Insana".
Cada inimigo mostra uma **foto** configurável, estilo Doom. Os inimigos **falam** áudios configuráveis quando chegam perto.

Fotos e áudios ficam no Firestore (plano grátis, sem Storage), como dataURL comprimido.
Sem fotos, o jogo usa os bichos 3D originais.

## Rodar

```bash
npm install
cp .env.example .env.local   # preencha com os dados do app web do Firebase
npm run dev
```

Outros comandos:

- `npm run typecheck`: TypeScript estrito.
- `npm test`: testes de unidade (Vitest).
- `npm run build`: build de produção em `dist/`.
- `npm run test:rules`: testa o `firestore.rules` no emulador. Precisa de Java no PATH.
- `npm run icons`: gera os PNGs do manifest a partir dos SVGs. Precisa do Playwright (`PLAYWRIGHT=/caminho/node_modules/playwright`).

Modo demo (só em `npm run dev`): abra `/?demo=1`. Usa duas fotos geradas e um bipe, sem Firestore.

O `.npmrc` liga `legacy-peer-deps`. Motivo: o `vite-plugin-pwa` ainda não declara suporte ao Vite 8, e o npm quebra na resolução.

## Variáveis de ambiente

Todas em `.env.local` (fora do git):

| Variável | Onde achar |
|---|---|
| `VITE_FIREBASE_API_KEY` | Console → Configurações do projeto → Seus apps |
| `VITE_FIREBASE_AUTH_DOMAIN` | idem |
| `VITE_FIREBASE_PROJECT_ID` | idem |
| `VITE_FIREBASE_APP_ID` | idem |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | idem |

## Configurar fotos e áudios

1. No jogo, toque na engrenagem pequena (ou abra `/#/config`).
2. Entre com o Google. Só o e-mail do dono configura. A trava real está no `firestore.rules`.
3. Fotos: escolha **Comum** ou **Chefe**. Depois toque em **Galeria** ou **Câmera**.
   - A foto vira JPEG de até 256 px. Acima de 90 mil caracteres, é recusada.
   - Chefes usam as fotos "Chefe". Sem nenhuma, usam as comuns.
4. Áudios: toque em **Enviar áudio** ou **Gravar**.
   - Máximo de 20 s. A gravação para sozinha.
   - Acima de 900 mil caracteres, é recusado. Grave trechos curtos.
5. Volte ao jogo. A mídia nova entra na próxima partida.

Cada inimigo fala no máximo uma vez por onda. Fala o mais perto, até 6 células, com 2,5 s entre falas.
O volume das vozes fica no menu e na pausa.

## Deploy

Requer Firebase CLI logado. O Auth precisa do provedor Google ativo no console.

```bash
firebase use --add          # escolhe o projeto e cria o .firebaserc
npm run build
firebase deploy             # hosting + firestore rules + índices
```

Depois do primeiro deploy, adicione o domínio do hosting em Auth → Configurações → Domínios autorizados, se faltar.
