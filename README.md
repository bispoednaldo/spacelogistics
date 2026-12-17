# Space Logistics: Gestão de Entregas

| Pasta | O que é |
|---|---|
| [`app/`](app/) | App nativo Android e iOS (Expo) |
| [`web/`](web/) | Versão web e servidor (Cloudflare Pages + D1) |

**Baixar o app Android:** https://github.com/bispoednaldo/spacelogistics/releases/latest/download/gestao-de-entregas.apk

O APK é gerado automaticamente a cada mudança em `app/` (`.github/workflows/apk.yml`).

No Cloudflare Pages, use `web` como diretório raiz, sem comando de build, com saída `public`.
