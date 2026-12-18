// Login pelo Cloudflare Access com "Managed OAuth" (código + PKCE). O Access valida o token
// e repassa à API o mesmo cabeçalho Cf-Access-Jwt-Assertion da versão web: o servidor não muda.
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

WebBrowser.maybeCompleteAuthSession();

type Sessao = { base: string; clientId: string; token: AuthSession.TokenResponseConfig; tokenEndpoint: string };
const K = 'sessao_access';
const web = Platform.OS === 'web';
// O armazenamento seguro pode recusar valores grandes (cerca de 2 KB): a sessão é gravada em partes.
const PARTE = 1800;
async function ler(k: string) {
  if (web) return AsyncStorage.getItem(k);
  const n = Number(await SecureStore.getItemAsync(k + '_n'));
  if (!n) return SecureStore.getItemAsync(k); // sessão gravada por versão anterior
  const partes = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${k}_${i}`)));
  return partes.some((p) => p === null) ? null : partes.join('');
}
async function apagar(k: string) {
  if (web) return AsyncStorage.removeItem(k);
  const n = Number(await SecureStore.getItemAsync(k + '_n'));
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}_${i}`);
  await SecureStore.deleteItemAsync(k + '_n');
  await SecureStore.deleteItemAsync(k);
}
async function gravar(k: string, v: string) {
  if (web) return AsyncStorage.setItem(k, v);
  await apagar(k);
  const n = Math.ceil(v.length / PARTE);
  for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}_${i}`, v.slice(i * PARTE, (i + 1) * PARTE));
  await SecureStore.setItemAsync(k + '_n', String(n));
}

export const redirectUri = () => AuthSession.makeRedirectUri({ scheme: 'gestaoentregas', path: 'oauth' });

async function descobrir(base: string) {
  const r = await fetch(`${base}/.well-known/oauth-authorization-server`);
  if (!r.ok) throw new Error('O login pelo aplicativo não está disponível. Avise o gestor.');
  return r.json() as Promise<{ authorization_endpoint: string; token_endpoint: string; registration_endpoint: string }>;
}

// limpar: encerra antes o login guardado no navegador (Access), para pedir o e-mail de novo. O encerramento e o
// pedido de acesso seguem numa só aba (logout → logout do app → autorização): sem tela intermediária do Access.
const EQUIPE = 'https://space-logistics.cloudflareaccess.com';
export async function entrar(base: string, limpar = false) {
  const meta = await descobrir(base);
  const uri = redirectUri();
  const reg = await fetch(meta.registration_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Space Logistics (app)', redirect_uris: [uri], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
  });
  if (!reg.ok) throw new Error(`O servidor recusou o acesso do aplicativo (código ${reg.status}). Avise o gestor.`);
  const { client_id } = await reg.json();
  const req = new AuthSession.AuthRequest({ clientId: client_id, redirectUri: uri, usePKCE: true, scopes: [], extraParams: { resource: base } });
  let code: string | undefined;
  if (limpar && !web) {
    const url = await req.makeAuthUrlAsync({ authorizationEndpoint: meta.authorization_endpoint });
    const noApp = `${base}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(url)}`;
    const r = await WebBrowser.openAuthSessionAsync(`${EQUIPE}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(noApp)}`, uri);
    if (r.type !== 'success') throw new Error('Login cancelado.');
    // o Access acrescenta state=logged_out ao retorno; o PKCE já amarra o código a este pedido
    const par = (k: string) => { const m = new RegExp('[?&]' + k + '=([^&#]*)').exec(r.url); return m ? decodeURIComponent(m[1]) : undefined; };
    if (par('error')) throw new Error('Login cancelado.');
    code = par('code');
  } else {
    const res = await req.promptAsync({ authorizationEndpoint: meta.authorization_endpoint });
    if (res.type !== 'success') throw new Error('Login cancelado.');
    code = res.params.code;
  }
  if (!code) throw new Error('Login cancelado.');
  const tk = await AuthSession.exchangeCodeAsync(
    { clientId: client_id, code, redirectUri: uri, extraParams: { code_verifier: req.codeVerifier!, resource: base } },
    { tokenEndpoint: meta.token_endpoint });
  await salvar({ base, clientId: client_id, token: tk.getRequestConfig(), tokenEndpoint: meta.token_endpoint });
}
const salvar = (s: Sessao) => gravar(K, JSON.stringify(s));
export async function sair() {
  await renovando?.catch(() => null); // senão uma renovação em curso regravaria a sessão apagada
  await apagar(K);
}
let renovando: Promise<string | null> | null = null;
export async function accessToken(forcar = false): Promise<string | null> {
  const bruto = await ler(K);
  if (!bruto) return null;
  const s: Sessao = JSON.parse(bruto);
  const t = new AuthSession.TokenResponse(s.token);
  if (!forcar && !t.shouldRefresh()) return t.accessToken;
  if (!t.refreshToken) return forcar ? null : t.accessToken;
  // uma renovação por vez: o refresh token pode ser de uso único
  renovando ??= (async () => {
    try {
      const n = await AuthSession.refreshAsync({ clientId: s.clientId, refreshToken: t.refreshToken, extraParams: { resource: s.base } }, { tokenEndpoint: s.tokenEndpoint });
      const cfg = n.getRequestConfig();
      await salvar({ ...s, token: { ...cfg, refreshToken: cfg.refreshToken || t.refreshToken } });
      return n.accessToken;
    } catch (e: any) {
      if (e instanceof AuthSession.TokenError || e?.name === 'TokenError' || e?.code === 'invalid_grant') return null; // sessão vencida
      throw e; // sem rede
    } finally { renovando = null; }
  })();
  return renovando;
}
