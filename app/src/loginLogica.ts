// Decisões puras do login pelo navegador (sem dependências do React Native, testáveis em Node).
export type Modo = 'app' | 'web';
// Tempo no primeiro plano, sem retorno do navegador, antes de mostrar a ajuda na tela de entrada.
export const ESPERA_AJUDA_MS = 4000;
// Link final que o aplicativo recebe (também quando o retorno passou antes pela página https).
export const RETORNO_APP = 'gestaoentregas://oauth';

// A 1ª tentativa volta pela página https do site (o Chrome do Android não bloqueia esse redirecionamento e a página
// tem um botão "Voltar ao app"); após cada falha seguida alterna para o link direto do app. Se o último login que
// deu certo foi pelo link direto, começa por ele.
export function escolherRetorno(falhasSeguidas: number, ultimoOk?: Modo | null): Modo {
  const inicio: Modo = ultimoOk === 'app' ? 'app' : 'web';
  const outro: Modo = inicio === 'app' ? 'web' : 'app';
  return falhasSeguidas % 2 === 0 ? inicio : outro;
}
export const retornoWeb = (base: string) => base.replace(/\/+$/, '') + '/oauth-retorno';

export function param(url: string, k: string): string | undefined {
  const m = new RegExp('[?&#]' + k + '=([^&#]*)').exec(url);
  if (!m) return undefined;
  try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch { return m[1]; }
}

export type Retorno = { tipo: 'codigo'; code: string } | { tipo: 'erro'; msg: string } | { tipo: 'ignorar' };
// Decide se um link recebido é a resposta DESTE pedido de login. Links de logins anteriores (o Android guarda o link
// que abriu o app) ou de outro pedido são ignorados.
export function analisarRetorno(url: string | null | undefined, estado: string, usados: ReadonlySet<string>, aceitaSemEstado = true): Retorno {
  if (!url || !url.startsWith(RETORNO_APP) || usados.has(url)) return { tipo: 'ignorar' };
  const st = param(url, 'state');
  // o Access troca o state por "logged_out" ao voltar do encerramento de sessão: o PKCE amarra o código ao pedido
  if (st && st !== estado && st !== 'logged_out') return { tipo: 'ignorar' };
  if (!st && !aceitaSemEstado) return { tipo: 'ignorar' };
  const erro = param(url, 'error');
  if (erro) return { tipo: 'erro', msg: param(url, 'error_description') || 'Login cancelado.' };
  const code = param(url, 'code');
  if (code) return { tipo: 'codigo', code };
  return { tipo: 'ignorar' };
}

export const MSG = {
  semRetorno: 'O navegador não devolveu você ao aplicativo. Se você já aprovou o acesso, toque em "Já autorizei, continuar". Se a página ficou em "Redirecting…", toque em "Entrar de novo".',
  aindaSem: 'Ainda não recebemos a confirmação. Volte ao navegador e toque em "Voltar ao app", ou use "Entrar de novo".',
  cancelado: 'Login cancelado.',
  semCodigo: 'O login terminou sem a autorização. Tente de novo.',
};

// ---- Pedido de login guardado (sobrevive se o Android matar o app com o navegador aberto) ----
export const VALIDADE_PEDIDO_MS = 10 * 60 * 1000;
export const VALIDADE_CLIENTE_MS = 24 * 3600 * 1000;
export type Pedido = { clientId: string; state: string; codeVerifier: string; redirectUri: string; modo: Modo; base: string; tokenEndpoint: string; em: number };
export type ClienteReg = { clientId: string; redirectUri: string; base: string; em: number };

export const lerPedido = (bruto: string | null | undefined): Pedido | null => {
  try {
    const p = JSON.parse(bruto || 'null');
    const ok = p && ['clientId', 'state', 'codeVerifier', 'redirectUri', 'base', 'tokenEndpoint'].every((k) => typeof p[k] === 'string' && p[k]) && (p.modo === 'app' || p.modo === 'web') && Number.isFinite(p.em);
    return ok ? (p as Pedido) : null;
  } catch { return null; }
};
export const pedidoVigente = (p: Pedido | null, agora: number) => !!p && agora >= p.em && agora - p.em <= VALIDADE_PEDIDO_MS;

export type Retomada = { acao: 'ignorar' } | { acao: 'expirado' } | { acao: 'codigo'; code: string } | { acao: 'erro'; msg: string };
// Um link gestaoentregas://oauth?code&state só conclui o login se o state for exatamente o do pedido guardado.
export function decidirRetomada(p: Pedido | null, url: string | null | undefined, agora: number, usados: ReadonlySet<string> = new Set()): Retomada {
  if (!p) return { acao: 'ignorar' };
  if (!pedidoVigente(p, agora)) return { acao: 'expirado' };
  if (!url || param(url, 'state') !== p.state) return { acao: 'ignorar' };
  const r = analisarRetorno(url, p.state, usados, false);
  return r.tipo === 'codigo' ? { acao: 'codigo', code: r.code } : r.tipo === 'erro' ? { acao: 'erro', msg: r.msg } : { acao: 'ignorar' };
}

// O cliente registrado no Access é reaproveitado se o retorno é o mesmo e o registro tem menos de 24 h.
export const clienteReaproveitavel = (c: ClienteReg | null | undefined, redirectUri: string, base: string, agora: number) =>
  !!c && !!c.clientId && c.redirectUri === redirectUri && c.base === base && agora >= c.em && agora - c.em < VALIDADE_CLIENTE_MS;
export const lerCliente = (bruto: string | null | undefined): ClienteReg | null => {
  try { const c = JSON.parse(bruto || 'null'); return c && typeof c.clientId === 'string' && typeof c.redirectUri === 'string' && typeof c.base === 'string' && Number.isFinite(c.em) ? c : null; } catch { return null; }
};

// ---- Endereço do servidor ----
const norm = (u: string) => u.trim().replace(/\/+$/, '');
// Com endereço padrão do app, ele manda: o salvo diferente é ignorado e apagado (não prende a troca de domínio).
export const escolherBase = (padrao: string, salvo: string | null | undefined): { base: string; limparSalvo: boolean } => {
  const p = norm(padrao || ''), s = norm(salvo || '');
  if (p) return { base: p, limparSalvo: !!s && s !== p };
  return { base: s, limparSalvo: false };
};
// Sem endereço padrão (desenvolvimento), só vale um host *.pages.dev ou o endereço salvo antes.
export const baseAceita = (b: string, padrao: string, salvo: string | null | undefined): boolean => {
  const x = norm(b), p = norm(padrao || ''), s = norm(salvo || '');
  if (!/^https:\/\/[^\s/]+$/.test(x)) return false;
  if (p) return x === p;
  if (s && x === s) return true;
  return /^https:\/\/([a-z0-9-]+\.)+pages\.dev$/i.test(x);
};
