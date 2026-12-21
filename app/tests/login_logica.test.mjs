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
