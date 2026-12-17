# Space Logistics

App e versão web seguem a mesma identidade: cores, fontes, símbolo, ícones (Bootstrap Icons) e menu.
Ao mudar a marca, altere `web/public/app.css` e `app/src/theme.ts` juntos.

Banco: Cloudflare D1 `spacelogistics` (`wrangler.toml`, na raiz).

| Pasta | O que é |
|---|---|
| [`app/`](app/) | App nativo Android e iOS (Expo) |
| [`web/`](web/) | Versão web e servidor (Cloudflare Pages + D1) |

**Baixar o app Android:** https://github.com/bispoednaldo/spacelogistics/releases/latest/download/gestao-de-entregas.apk

O APK é gerado automaticamente a cada mudança em `app/` (`.github/workflows/apk.yml`).

No Cloudflare Pages, use `web` como diretório raiz, sem comando de build, com saída `public`.

O Cloudflare Pages publica a partir da raiz: diretório raiz vazio no painel. Rode os comandos do wrangler na raiz.
