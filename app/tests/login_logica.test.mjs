// Decisão de tentativa/ordem do login e filtragem de links de retorno. Rode com esbuild no NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'll-')), 'll.mjs');
await esbuild.build({ entryPoints: [path.join(src, 'loginLogica.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { escolherRetorno, retornoWeb, analisarRetorno, param, ESPERA_AJUDA_MS } = await import(pathToFileURL(out));

// ordem: 1ª tentativa pelo site (https), depois alterna
assert.equal(escolherRetorno(0), 'web');
assert.equal(escolherRetorno(1), 'app');
assert.equal(escolherRetorno(2), 'web');
assert.equal(escolherRetorno(3, null), 'app');
// se o link direto do app foi o último que funcionou, começa por ele
assert.equal(escolherRetorno(0, 'app'), 'app');
assert.equal(escolherRetorno(1, 'app'), 'web');
assert.equal(escolherRetorno(0, 'web'), 'web');
assert.equal(retornoWeb('https://x.pages.dev/'), 'https://x.pages.dev/oauth-retorno');
assert.equal(ESPERA_AJUDA_MS, 4000);

const E = 'abc123', usados = new Set();
const ok = 'gestaoentregas://oauth?code=C1&state=abc123';
assert.deepEqual(analisarRetorno(ok, E, usados), { tipo: 'codigo', code: 'C1' });
// link antigo (state de outro pedido) é ignorado
assert.equal(analisarRetorno('gestaoentregas://oauth?code=OLD&state=zzz', E, usados).tipo, 'ignorar');
// state=logged_out (volta do encerramento de sessão do Access) é aceito
assert.equal(analisarRetorno('gestaoentregas://oauth?code=C2&state=logged_out', E, usados).tipo, 'codigo');
// sem state: aceito por padrão (PKCE amarra), recusável
assert.equal(analisarRetorno('gestaoentregas://oauth?code=C3', E, usados).tipo, 'codigo');
assert.equal(analisarRetorno('gestaoentregas://oauth?code=C3', E, usados, false).tipo, 'ignorar');
// link já usado, vazio, de outro esquema ou sem código
usados.add(ok);
assert.equal(analisarRetorno(ok, E, usados).tipo, 'ignorar');
assert.equal(analisarRetorno(null, E, usados).tipo, 'ignorar');
assert.equal(analisarRetorno('https://x/oauth-retorno?code=1&state=abc123', E, usados).tipo, 'ignorar');
assert.equal(analisarRetorno('gestaoentregas://oauth', E, usados).tipo, 'ignorar');
// erro devolvido pelo servidor
assert.deepEqual(analisarRetorno('gestaoentregas://oauth?error=access_denied&error_description=Negado+pelo+gestor&state=abc123', E, new Set()), { tipo: 'erro', msg: 'Negado pelo gestor' });
assert.equal(param('a://b?x=1&y=%C3%A1', 'y'), 'á');
console.log('login_logica ok');

// ---- pedido guardado (retomada após o Android matar o app) ----
{
  const L = await import(pathToFileURL(out));
  const t0 = 1_000_000_000_000;
  const ped = { clientId: 'cid', state: 'S1', codeVerifier: 'V', redirectUri: 'gestaoentregas://oauth', modo: 'app', base: 'https://x.pages.dev', tokenEndpoint: 'https://x/token', em: t0 };
  assert.deepEqual(L.lerPedido(JSON.stringify(ped)), ped);
  assert.equal(L.lerPedido('lixo'), null);
  assert.equal(L.lerPedido(JSON.stringify({ ...ped, codeVerifier: '' })), null);
  assert.equal(L.lerPedido(JSON.stringify({ ...ped, modo: 'x' })), null);
  assert.equal(L.VALIDADE_PEDIDO_MS, 600000);
  assert.equal(L.pedidoVigente(ped, t0 + 599000), true);
  assert.equal(L.pedidoVigente(ped, t0 + 601000), false);
  assert.equal(L.pedidoVigente(null, t0), false);
  const link = 'gestaoentregas://oauth?code=C9&state=S1';
  assert.deepEqual(L.decidirRetomada(ped, link, t0 + 1000), { acao: 'codigo', code: 'C9' });
  assert.deepEqual(L.decidirRetomada(ped, 'gestaoentregas://oauth?code=C9&state=OUTRO', t0 + 1000), { acao: 'ignorar' });
  assert.deepEqual(L.decidirRetomada(ped, 'gestaoentregas://oauth?code=C9', t0 + 1000), { acao: 'ignorar' }, 'sem state não vale');
  assert.deepEqual(L.decidirRetomada(ped, 'gestaoentregas://oauth?code=C9&state=logged_out', t0 + 1000), { acao: 'ignorar' });
  assert.deepEqual(L.decidirRetomada(ped, 'https://outro?code=1&state=S1', t0 + 1000), { acao: 'ignorar' });
  assert.deepEqual(L.decidirRetomada(ped, null, t0 + 1000), { acao: 'ignorar' });
  assert.deepEqual(L.decidirRetomada(ped, link, t0 + 700000), { acao: 'expirado' });
  assert.deepEqual(L.decidirRetomada(null, link, t0), { acao: 'ignorar' });
  assert.deepEqual(L.decidirRetomada(ped, link, t0 + 1000, new Set([link])), { acao: 'ignorar' }, 'link já usado');
  assert.equal(L.decidirRetomada(ped, 'gestaoentregas://oauth?error=access_denied&state=S1', t0 + 1000).acao, 'erro');
  // cliente do Access reaproveitado
  const cli = { clientId: 'c1', redirectUri: 'gestaoentregas://oauth', base: 'https://x.pages.dev', em: t0 };
  assert.equal(L.clienteReaproveitavel(cli, 'gestaoentregas://oauth', 'https://x.pages.dev', t0 + 23 * 3600e3), true);
  assert.equal(L.clienteReaproveitavel(cli, 'gestaoentregas://oauth', 'https://x.pages.dev', t0 + 24 * 3600e3), false);
  assert.equal(L.clienteReaproveitavel(cli, 'https://x.pages.dev/oauth-retorno', 'https://x.pages.dev', t0 + 1000), false, 'retorno diferente');
  assert.equal(L.clienteReaproveitavel(cli, 'gestaoentregas://oauth', 'https://y.pages.dev', t0 + 1000), false, 'outro servidor');
  assert.equal(L.clienteReaproveitavel(null, 'a', 'b', t0), false);
  assert.deepEqual(L.lerCliente(JSON.stringify(cli)), cli);
  assert.equal(L.lerCliente('x'), null);
  // endereço do servidor
  assert.deepEqual(L.escolherBase('https://novo.pages.dev', 'https://velho.pages.dev'), { base: 'https://novo.pages.dev', limparSalvo: true });
  assert.deepEqual(L.escolherBase('https://novo.pages.dev/', 'https://novo.pages.dev'), { base: 'https://novo.pages.dev', limparSalvo: false });
  assert.deepEqual(L.escolherBase('https://novo.pages.dev', null), { base: 'https://novo.pages.dev', limparSalvo: false });
  assert.deepEqual(L.escolherBase('', 'https://velho.pages.dev'), { base: 'https://velho.pages.dev', limparSalvo: false });
  assert.deepEqual(L.escolherBase('', null), { base: '', limparSalvo: false });
  assert.equal(L.baseAceita('https://a.pages.dev', 'https://a.pages.dev', null), true);
  assert.equal(L.baseAceita('https://b.pages.dev', 'https://a.pages.dev', null), false, 'padrão manda');
  assert.equal(L.baseAceita('https://b.pages.dev', '', null), true);
  assert.equal(L.baseAceita('https://meu.dominio.com', '', null), false);
  assert.equal(L.baseAceita('https://meu.dominio.com', '', 'https://meu.dominio.com'), true, 'o salvo antes vale');
  assert.equal(L.baseAceita('https://evil.com/x.pages.dev', '', null), false);
  assert.equal(L.baseAceita('http://a.pages.dev', '', null), false);
  assert.equal(L.baseAceita('https://pages.dev.evil.com', '', null), false);
}
console.log('login_logica: retomada ok');
