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
