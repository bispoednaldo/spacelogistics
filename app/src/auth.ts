// Login pelo Cloudflare Access com "Managed OAuth" (código + PKCE). O Access valida o token
// e repassa à API o mesmo cabeçalho Cf-Access-Jwt-Assertion da versão web: o servidor não muda.
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Platform } from 'react-native';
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

// Toda chamada de rede do login tem prazo: sem ele, uma conexão parada deixava a tela "Abrindo…" para sempre.
async function comPrazo<T>(p: Promise<T>, etapa: string, ms = 20000): Promise<T> {
  let t: any;
  const prazo = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error(`O servidor demorou a responder (${etapa}). Verifique a internet e tente de novo.`)), ms); });
  try { return await Promise.race([p, prazo]); } finally { clearTimeout(t); }
}
const buscar = (url: string, init: RequestInit | undefined, etapa: string) => {
  const ctl = new AbortController();
  return comPrazo(fetch(url, { ...init, signal: ctl.signal }).catch((e) => { throw ctl.signal.aborted ? e : new Error(`Sem conexão (${etapa}). Verifique a internet e tente de novo.`); }), etapa).catch((e) => { ctl.abort(); throw e; });
};
// Abre o navegador de login e devolve o endereço de retorno. Além do retorno normal do navegador, escuta o link do
// aplicativo: em alguns aparelhos o Android reabre o app com o link e o navegador nunca "termina", deixando o login preso.
let inicialUsado = '';
async function abrirLogin(url: string, retorno: string): Promise<string | null> {
  let sub: { remove(): void } | undefined;
  const link = new Promise<string>((res) => {
    sub = Linking.addEventListener('url', (e) => { if (e.url && e.url.startsWith(retorno)) res(e.url); });
  });
  // No Android o navegador costuma "fechar" (o app volta ao primeiro plano) um instante ANTES de o link de retorno chegar.
  // Dar o login por cancelado nesse momento era o que deixava o acesso travado no redirecionamento: espera-se o link um pouco mais.
  const aguardarLink = async () => {
    const inicial = await Linking.getInitialURL().catch(() => null);
    if (inicial && inicial.startsWith(retorno) && inicial !== inicialUsado) { inicialUsado = inicial; return inicial; }
    return Promise.race([link, new Promise<null>((res) => setTimeout(() => res(null), 4000))]);
  };
  // link de um login anterior não vale para este
  try { const antigo = await Linking.getInitialURL(); if (antigo && antigo.startsWith(retorno) && !inicialUsado) inicialUsado = antigo; } catch { /* sem link inicial */ }
  try {
    const r = await Promise.race([
      WebBrowser.openAuthSessionAsync(url, retorno).then((x) => (x.type === 'success' ? x.url : aguardarLink()),
        (e) => { throw new Error(/already open|locked/i.test(String(e?.message)) ? 'O navegador de login já está aberto. Feche-o e tente de novo.' : 'Não foi possível abrir o navegador de login. Tente de novo.'); }),
      link,
    ]);
    try { WebBrowser.dismissBrowser(); } catch { /* já fechado */ }
    return r;
  } finally { sub?.remove(); }
}

async function descobrir(base: string) {
  const r = await buscar(`${base}/.well-known/oauth-authorization-server`, undefined, 'configuração do login');
  if (!r.ok) throw new Error('O login pelo aplicativo não está disponível. Avise o gestor.');
  return r.json() as Promise<{ authorization_endpoint: string; token_endpoint: string; registration_endpoint: string }>;
}

// limpar: encerra antes o login guardado no navegador (Access), para pedir o e-mail de novo. O encerramento e o
// pedido de acesso seguem numa só aba (logout → logout do app → autorização): sem tela intermediária do Access.
const EQUIPE = 'https://space-logistics.cloudflareaccess.com';
export async function entrar(base: string, limpar = false) {
  const meta = await descobrir(base);
  const uri = redirectUri();
  const reg = await buscar(meta.registration_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Space Logistics (app)', redirect_uris: [uri], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
  }, 'registro do aplicativo');
  if (!reg.ok) throw new Error(`O servidor recusou o acesso do aplicativo (código ${reg.status}). Avise o gestor.`);
  const { client_id } = await reg.json();
  const req = new AuthSession.AuthRequest({ clientId: client_id, redirectUri: uri, usePKCE: true, scopes: [], extraParams: { resource: base } });
  let code: string | undefined;
  if (limpar && !web) {
    const url = await req.makeAuthUrlAsync({ authorizationEndpoint: meta.authorization_endpoint });
    const noApp = `${base}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(url)}`;
    const volta = await abrirLogin(`${EQUIPE}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(noApp)}`, uri);
    if (!volta) throw new Error('Login cancelado.');
    // o Access acrescenta state=logged_out ao retorno; o PKCE já amarra o código a este pedido
    const par = (k: string) => { const m = new RegExp('[?&]' + k + '=([^&#]*)').exec(volta); return m ? decodeURIComponent(m[1]) : undefined; };
    if (par('error')) throw new Error('Login cancelado.');
    code = par('code');
  } else {
    // sem a tela de logout: o mesmo caminho, direto para a autorização
    const url = await req.makeAuthUrlAsync({ authorizationEndpoint: meta.authorization_endpoint });
    const volta = await abrirLogin(url, uri);
    if (!volta) throw new Error('Login cancelado.');
    const par = (k: string) => { const m = new RegExp('[?&]' + k + '=([^&#]*)').exec(volta); return m ? decodeURIComponent(m[1]) : undefined; };
    if (par('error')) throw new Error(par('error_description') || 'Login cancelado.');
    code = par('code');
  }
  if (!code) throw new Error('O login terminou sem o código de acesso. Tente de novo.');
  const tk = await comPrazo(AuthSession.exchangeCodeAsync(
    { clientId: client_id, code, redirectUri: uri, extraParams: { code_verifier: req.codeVerifier!, resource: base } },
    { tokenEndpoint: meta.token_endpoint }), 'troca do código');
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
      // com prazo: sem ele, uma renovação parada deixava o app em "Abrindo…" para sempre (vira falta de rede)
      const n = await comPrazo(AuthSession.refreshAsync({ clientId: s.clientId, refreshToken: t.refreshToken, extraParams: { resource: s.base } }, { tokenEndpoint: s.tokenEndpoint }), 'renovação do acesso');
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
