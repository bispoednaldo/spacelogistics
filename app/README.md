# Gestão de Entregas: app Android e iOS (Expo)

Usa o mesmo servidor (Cloudflare Pages + D1) do app web. O servidor e a versão web estão em [`../web`](../web).

## 1. Cloudflare: liberar o login do app (uma vez)
Zero Trust > Access controls > Applications > (seu app) > Edit > Advanced settings:
1. Ative **Managed OAuth**.
2. Em URIs de redirecionamento permitidas, adicione exatamente `gestaoentregas://oauth`.
3. Salve. Sugestão: access token de 15 minutos e sessão de 30 dias.

Não muda nada no código do servidor nem no `POLICY_AUD`.

## 2. Endereço do app
Em `app.json`, preencha `expo.extra.apiUrl` com o endereço publicado (`https://....pages.dev`).
Em branco, a tela de entrada pede o endereço.

## 3. Gerar os aplicativos
O APK sai pronto pelo GitHub (ver o README da raiz). Para lojas e iOS, use o EAS (Node 22+ e conta em expo.dev), dentro de `app/`:
```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview      # APK para instalar direto no celular
npx eas-cli@latest build -p android --profile production   # pacote para a Play Store
npx eas-cli@latest build -p ios --profile production       # exige conta Apple Developer paga
```
O login não funciona no Expo Go (ele não usa o esquema `gestaoentregas://`): teste com o APK.

Antes de publicar nas lojas, confira o identificador `br.com.spacelogistics.entregas` em `app.json`; ele não pode mudar depois.

## Teste local sem Cloudflare
Com o servidor em `wrangler dev` e `DEV_EMAIL` definido:
```bash
EXPO_PUBLIC_SEM_LOGIN=1 EXPO_PUBLIC_API_URL=http://localhost:8787 npx expo start --web
```
