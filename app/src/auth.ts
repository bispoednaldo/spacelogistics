// Login pelo Cloudflare Access com "Managed OAuth" (código + PKCE). O Access valida o token
// e repassa à API o mesmo cabeçalho Cf-Access-Jwt-Assertion da versão web: o servidor não muda.
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { AppState, Linking, Platform } from 'react-native';
import { API_PADRAO, EQUIPE } from './config';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ESPERA_AJUDA_MS, MSG, RETORNO_APP, analisarRetorno, param, escolherRetorno, retornoWeb, decidirRetomada, clienteReaproveitavel, lerCliente, lerPedido, pedidoVigente, type Modo, type Pedido } from './loginLogica';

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

// Endereço https do retorno (página estática que repassa para gestaoentregas://oauth). Usa o servidor informado.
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
// ---- Espera pelo retorno do navegador ----
// O retorno pode chegar de três jeitos: resultado do navegador, evento 'url' do Linking ou link inicial do Android.
// Todos são conferidos; links antigos ou de outro pedido são ignorados (analisarRetorno).
export type EstadoLogin = { aguardando: boolean; semRetorno: boolean; modo: Modo };
let estado: EstadoLogin = { aguardando: false, semRetorno: false, modo: 'app' };
const ouvintes = new Set<() => void>();
const mudar = (p: Partial<EstadoLogin>) => { estado = { ...estado, ...p }; ouvintes.forEach((f) => f()); };
export const estadoLogin = () => estado;
export const assinarLogin = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

// Diário curto do login (sem códigos nem tokens): ajuda a entender, por captura de tela, onde o login parou.
const diario: string[] = [];
export const registrarLogin = (t: string) => { const d = new Date(); const h = [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':'); diario.push(`${h} ${t}`); if (diario.length > 40) diario.shift(); ouvintes.forEach((f) => f()); };
export const diarioLogin = () => diario.slice();
const descreverLink = (u: string | null | undefined, st: string) => !u ? 'sem link' : !u.startsWith(RETORNO_APP) ? 'link de outro tipo' : `link do app (${param(u, 'code') ? 'com código' : 'sem código'}, ${param(u, 'error') ? 'erro ' + param(u, 'error') : 'sem erro'}, estado ${!param(u, 'state') ? 'ausente' : param(u, 'state') === st ? 'ok' : param(u, 'state') === 'logged_out' ? 'logged_out' : 'diferente'})`;

class ErroReinicio extends Error { contaFalha = true; constructor() { super('reiniciar'); } }
type Espera = { checar(): Promise<boolean>; reiniciar(): void; cancelar(): void };
let espera: Espera | null = null;
let ultimoLink = '';
let ouvindo = false;
const usados = new Set<string>();
let falhasSeguidas = 0;
function ouvirLinks() { // um só ouvinte para o app todo: não duplica e não perde links que chegam fora de uma espera
  if (ouvindo) return; ouvindo = true;
  Linking.addEventListener('url', (e) => { if (e.url) { ultimoLink = e.url; if (espera) espera.checar(); else aoLinkSolto?.(); } });
}
// Link do app que chega sem uma espera em andamento (o Android matou o app com o navegador aberto): quem assina tenta retomar.
let aoLinkSolto: (() => void) | null = null;
export const assinarLinkSolto = (f: () => void) => { aoLinkSolto = f; ouvirLinks(); return () => { if (aoLinkSolto === f) aoLinkSolto = null; }; };
// "Já autorizei, continuar": lê o link de novo. Devolve false se nada chegou.
export const jaAutorizei = async () => (espera ? espera.checar() : false);
export const reiniciarLogin = () => espera?.reiniciar();
export const cancelarLogin = () => espera?.cancelar();

async function abrirLogin(url: string, estadoEsperado: string): Promise<string> {
  ouvirLinks();
  // links de logins anteriores não valem para este
  usados.add(ultimoLink);
  const ini0 = await Linking.getInitialURL().catch(() => null);
  if (ini0) usados.add(ini0);
  return new Promise<string>((resolve, reject) => {
    let fim = false; let timer: any; let poll: any;
    const finalizar = (f: () => void) => {
      if (fim) return; fim = true;
      clearTimeout(timer); clearInterval(poll); app.remove(); espera = null;
      mudar({ aguardando: false, semRetorno: false });
      try { WebBrowser.dismissBrowser(); } catch { /* já fechado */ }
      f();
    };
    const aceitar = (u: string | null | undefined): boolean => {
      const a = analisarRetorno(u, estadoEsperado, usados);
      if (a.tipo === 'ignorar') return false;
      registrarLogin('retorno aceito: ' + descreverLink(u, estadoEsperado));
      usados.add(u!);
      finalizar(() => resolve(u!));
      return true;
    };
    const checar = async () => {
      if (fim) return true;
      if (aceitar(ultimoLink)) return true;
      return aceitar(await Linking.getInitialURL().catch(() => null));
    };
    // conta só o tempo com o aplicativo à vista; passado o prazo, mostra a ajuda na tela de entrada
    const armar = () => {
      if (fim || timer || AppState.currentState !== 'active') return;
      timer = setTimeout(() => { timer = null; if (!fim) mudar({ semRetorno: true }); }, ESPERA_AJUDA_MS);
    };
    const app = AppState.addEventListener('change', (st) => {
      if (st === 'active') { checar(); armar(); } else { clearTimeout(timer); timer = null; }
    });
    espera = {
      checar,
      reiniciar: () => finalizar(() => reject(new ErroReinicio())),
      cancelar: () => finalizar(() => reject(Object.assign(new Error(MSG.cancelado), { contaFalha: true }))),
    };
    mudar({ aguardando: true, semRetorno: false });
    poll = setInterval(() => { checar(); }, 1000);
    WebBrowser.openAuthSessionAsync(url, RETORNO_APP).then(
      (x) => { registrarLogin('navegador: ' + x.type + (x.type === 'success' ? ' (' + descreverLink((x as any).url, estadoEsperado) + ')' : '')); if (fim) return; if (!(x.type === 'success' && aceitar(x.url))) { checar().then(() => armar()); } },
      (e) => { registrarLogin('navegador falhou: ' + String(e?.message).slice(0, 80)); finalizar(() => reject(new Error(/already open|locked/i.test(String(e?.message)) ? 'O navegador de login já está aberto. Feche-o e tente de novo.' : 'Não foi possível abrir o navegador de login. Tente de novo.'))); },
    );
  });
}

async function descobrir(base: string) {
  const r = await buscar(`${base}/.well-known/oauth-authorization-server`, undefined, 'configuração do login');
  if (!r.ok) throw new Error('O login pelo aplicativo não está disponível. Avise o gestor.');
  return r.json() as Promise<{ authorization_endpoint: string; token_endpoint: string; registration_endpoint: string }>;
}

// limpar: encerra antes o login guardado no navegador (Access), para pedir o e-mail de novo. O encerramento e o
// pedido de acesso seguem numa só aba (logout → logout do app → autorização): sem tela intermediária do Access.
const MODO_OK = 'login_modo_ok';
const PEDIDO = 'pedido_login', CLIENTE = 'cliente_access';
const apagarPedido = () => apagar(PEDIDO).catch(() => {});
export async function entrar(base: string, limpar = false) {
  const meta = await descobrir(base);
  for (;;) {
    const ok = (await AsyncStorage.getItem(MODO_OK).catch(() => null)) as Modo | null;
    const modo = escolherRetorno(falhasSeguidas, ok);
    mudar({ modo }); registrarLogin(`tentativa ${falhasSeguidas + 1}: retorno pelo ${modo === 'web' ? 'site' : 'aplicativo'}${limpar ? ', com troca de conta' : ''}`);
    try {
      await tentativa(base, meta, limpar, modo);
      falhasSeguidas = 0;
      await AsyncStorage.setItem(MODO_OK, modo).catch(() => {});
      return;
    } catch (e: any) {
      registrarLogin('falhou: ' + String(e?.message).slice(0, 120));
      await AsyncStorage.removeItem(CLIENTE).catch(() => {}); // após qualquer falha, o próximo pedido registra um cliente novo
      if (e?.contaFalha) falhasSeguidas++;
      if (e instanceof ErroReinicio) continue; // "Entrar de novo": cliente novo e o outro caminho de retorno
      throw e;
    }
  }
}
// O pedido (state/PKCE) é novo a cada tentativa e fica guardado no SecureStore até terminar, para o login poder
// ser retomado se o Android matar o app enquanto o navegador está aberto. O cliente do Access é reaproveitado
// (mesmo retorno, menos de 24 h) para não acumular clientes; após qualquer falha, um novo é registrado.
type Meta = { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
async function tentativa(base: string, meta: Meta, limpar: boolean, modo: Modo) {
  const uri = modo === 'web' ? retornoWeb(base) : redirectUri();
  const agora = Date.now();
  const antigo = lerCliente(await AsyncStorage.getItem(CLIENTE).catch(() => null));
  let client_id: string;
  if (clienteReaproveitavel(antigo, uri, base, agora)) { client_id = antigo!.clientId; registrarLogin('aplicativo já registrado no Access: reaproveitando'); }
  else {
    const reg = await buscar(meta.registration_endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'Space Logistics (app)', redirect_uris: [uri], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
    }, 'registro do aplicativo');
    if (!reg.ok && modo === 'web') { registrarLogin(`Access recusou o retorno pelo site (código ${reg.status}): usando o link do app`); throw new ErroReinicio(); }
    if (!reg.ok) throw new Error(`O servidor recusou o acesso do aplicativo (código ${reg.status}). Avise o gestor.`);
    client_id = (await reg.json()).client_id; registrarLogin('aplicativo registrado no Access');
    await AsyncStorage.setItem(CLIENTE, JSON.stringify({ clientId: client_id, redirectUri: uri, base, em: agora })).catch(() => {});
  }
  const req = new AuthSession.AuthRequest({ clientId: client_id, redirectUri: uri, usePKCE: true, scopes: [], extraParams: { resource: base } });
  const url = await req.makeAuthUrlAsync({ authorizationEndpoint: meta.authorization_endpoint });
  let inicio = url;
  if (limpar && !web) {
    // encerra antes o login guardado no navegador, para pedir o e-mail de novo (numa só aba, sem tela intermediária)
    const noApp = `${base}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(url)}`;
    inicio = `${EQUIPE}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(noApp)}`;
  }
  try {
    await gravar(PEDIDO, JSON.stringify({ clientId: client_id, state: req.state, codeVerifier: req.codeVerifier!, redirectUri: uri, modo, base, tokenEndpoint: meta.token_endpoint, em: Date.now() } satisfies Pedido)).catch(() => registrarLogin('não foi possível guardar o pedido de login'));
    const volta = await abrirLogin(inicio, req.state);
    const r = analisarRetorno(volta, req.state, new Set());
    if (r.tipo === 'erro') throw Object.assign(new Error(r.msg), { contaFalha: true });
    if (r.tipo !== 'codigo') throw Object.assign(new Error(MSG.semCodigo), { contaFalha: true });
    registrarLogin('trocando o código pelo acesso…');
    await trocarCodigo({ clientId: client_id, redirectUri: uri, codeVerifier: req.codeVerifier!, base, tokenEndpoint: meta.token_endpoint }, r.code);
  } finally { await apagarPedido(); }
}
async function trocarCodigo(p: { clientId: string; redirectUri: string; codeVerifier: string; base: string; tokenEndpoint: string }, code: string) {
  const tk = await comPrazo(AuthSession.exchangeCodeAsync(
    { clientId: p.clientId, code, redirectUri: p.redirectUri, extraParams: { code_verifier: p.codeVerifier, resource: p.base } },
    { tokenEndpoint: p.tokenEndpoint }), 'troca do código');
  await salvar({ base: p.base, clientId: p.clientId, token: tk.getRequestConfig(), tokenEndpoint: p.tokenEndpoint });
  registrarLogin('acesso recebido e guardado');
}

// Retoma o login guardado: ao abrir o app ou voltar ao primeiro plano com um link do app cujo state bate com o pedido
// guardado. Devolve o endereço do servidor se concluiu; null se não há o que retomar; lança erro se o login falhou.
let retomando: Promise<string | null> | null = null;
export const retomarLogin = (): Promise<string | null> => {
  if (espera) return Promise.resolve(null); // há uma espera em andamento neste processo: ela cuida do retorno
  retomando ??= (async () => {
    const p = lerPedido(await ler(PEDIDO).catch(() => null));
    if (!p) return null;
    if (!pedidoVigente(p, Date.now())) { registrarLogin('pedido de login guardado venceu: descartado'); await apagarPedido(); return null; }
    ouvirLinks();
    for (const u of [ultimoLink, await Linking.getInitialURL().catch(() => null)]) {
      const d = decidirRetomada(p, u, Date.now(), usados);
      if (d.acao === 'ignorar' || d.acao === 'expirado') continue;
      usados.add(u!);
      registrarLogin('retomando o login guardado: ' + descreverLink(u, p.state));
      try {
        if (d.acao === 'erro') throw new Error(d.msg);
        await trocarCodigo(p, d.code);
        return p.base;
      } catch (e: any) {
        registrarLogin('retomada falhou: ' + String(e?.message).slice(0, 120));
        await AsyncStorage.removeItem(CLIENTE).catch(() => {});
        throw e;
      } finally { await apagarPedido(); }
    }
    return null;
  })().finally(() => { retomando = null; });
  return retomando;
};
const salvar = (s: Sessao) => gravar(K, JSON.stringify(s));
export async function sair() {
  await renovando?.catch(() => null); // senão uma renovação em curso regravaria a sessão apagada
  await apagar(K);
}
let renovando: Promise<string | null> | null = null;
export async function accessToken(forcar = false): Promise<string | null> {
  if (renovando) return renovando; // enquanto a sessão nova é gravada em partes, a leitura veria "sem sessão"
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
