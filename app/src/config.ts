import Constants from 'expo-constants';
// Endereço do app publicado no Cloudflare Pages (ex.: https://seu-app.pages.dev). Vazio = perguntado na tela de entrada.
export const API_PADRAO: string = process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra as any)?.apiUrl || '';
// Só para teste local com `wrangler dev` (o servidor usa DEV_EMAIL e só aceita isso em localhost)
export const SEM_LOGIN = process.env.EXPO_PUBLIC_SEM_LOGIN === '1';
// Equipe (Cloudflare Access) usada para encerrar o login guardado no navegador ao trocar de conta.
export const EQUIPE = 'https://space-logistics.cloudflareaccess.com';
