// api.ts com 5xx/503, mensagens e fila (409 vai para "não aceitos" sem perder dados). Rode com esbuild no NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'api-')), 'api.mjs');
const stubs = {
  './auth': `export const accessToken = async (f) => { globalThis.__tok.push(!!f); return 'tok'; };`,
  './config': `export const SEM_LOGIN = false;`,
  '@react-native-async-storage/async-storage': `const m = (globalThis.__mem ??= new Map()); export default { getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } };`,
};
const plugin = { name: 'stubs', setup(b) {
  b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: a.path, namespace: 'stub' } : null));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
} };
await esbuild.build({ entryPoints: [path.join(src, 'api.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [plugin] });
globalThis.__tok = [];
const A = await import(pathToFileURL(out));

const resp = (status, body, ct = 'application/json') => ({ status, ok: status >= 200 && status < 300, headers: { get: () => ct }, json: async () => { if (typeof body === 'string' && ct !== 'application/json') throw new Error('html'); return body; } });
let chamadas = [];
const fake = (...rs) => { chamadas = []; globalThis.fetch = async (u, i) => { chamadas.push({ u, i }); const r = rs.length > 1 ? rs.shift() : rs[0]; return typeof r === 'function' ? r() : r; }; };
A.setBase('https://x.pages.dev');

// 503 acesso_indisponivel: 'rede', sem repetir com renovação forçada
globalThis.__tok = [];
fake(resp(503, { erro: 'acesso_indisponivel' }));
await assert.rejects(A.api('GET', '/boot'), (e) => e instanceof A.ApiErr && e.tipo === 'rede' && e.codigo === 'acesso_indisponivel');
assert.equal(chamadas.length, 1, 'não repete');
assert.deepEqual(globalThis.__tok, [false], 'não força renovação do acesso');
// qualquer 5xx (inclusive HTML do Cloudflare) é rede
for (const st of [500, 502, 504]) { fake(resp(st, '<html>', 'text/html')); await assert.rejects(A.api('GET', '/boot'), (e) => e.tipo === 'rede'); }
// 401 continua sendo sessão (uma renovação forçada)
globalThis.__tok = []; fake(resp(401, {}));
await assert.rejects(A.api('GET', '/boot'), (e) => e.tipo === 'sessao');
assert.deepEqual(globalThis.__tok, [false, true]);
// mensagens
const m = (c) => A.errMsg(new A.ApiErr('http', c));
assert.equal(m('empresas_vazias'), 'Não é possível salvar sem nenhuma empresa. Mantenha ao menos uma.');
assert.equal(m('empresa_repetida'), 'Há duas empresas com o mesmo identificador. Revise o cadastro.');
assert.equal(m('caminho_invalido'), 'Endereço inválido.');
assert.equal(m('muitos_pedidos'), 'Você já tem muitos pedidos abertos. Aguarde o gestor responder.');
assert.equal(m('conflito'), 'Este dia foi alterado em outro aparelho. Abra-o de novo e confira.');
assert.match(A.errMsg(new A.ApiErr('rede', 'acesso_indisponivel')), /Sem conexão/);

// fila: 503 não tira nada da fila nem recusa; 409 vai para "não aceitos" com os dados e mensagem clara
const mem = globalThis.__mem;
const dia = { rotas: [{ nome: 'Rota A' }] };
await A.enfileirar({ u: 'u1', method: 'PUT', path: '/dias/m1/2026-12-10', body: dia, v: '3' });
fake(resp(503, { erro: 'acesso_indisponivel' }));
let r = await A.esvaziar('u1');
assert.equal(r.enviados, 0); assert.equal(r.naoAceitos, 0); assert.equal(r.sessaoVencida, false); assert.equal(r.pausa, '');
assert.equal((await A.fila()).length, 1, 'a fila continua');
assert.equal((await A.recusados()).length, 0);
fake(resp(409, { erro: 'conflito', v: '9', atual: { rotas: [] } }));
r = await A.esvaziar('u1');
assert.equal(r.naoAceitos, 1); assert.equal((await A.fila()).length, 0);
const rec = await A.recusados();
assert.equal(rec.length, 1); assert.deepEqual(rec[0].body, dia, 'nada se perde');
assert.equal(rec[0].msg, 'Este dia foi alterado em outro aparelho. Abra-o de novo e confira.');
assert.deepEqual(r.motivos, [rec[0].msg]);
assert.match(chamadas[0].u, /\?v=3$/, 'sempre envia a versão');
// "usar o meu": reenvia a partir da versão do servidor
await A.reenviar(rec[0].id);
assert.equal((await A.fila())[0].v, '9');
// guardar não espera a rede: um lançamento feito durante um envio lento já fica no aparelho, e nenhum se perde
globalThis.__mem.clear(); let solta; chamadas = [];
globalThis.fetch = async (u, i) => { chamadas.push({ u, i }); if (chamadas.length === 1) await new Promise((ok) => { solta = ok; }); return resp(200, { v: String(chamadas.length), dia: { ent: chamadas.length } }); };
await A.enfileirar({ u: 'u1', method: 'PUT', path: '/dias/m1/2026-12-11', body: dia, v: '0' });
const env = A.esvaziar('u1'); await new Promise((ok) => setTimeout(ok, 10));
const q = await A.enfileirar({ u: 'u1', method: 'PUT', path: '/dias/m1/2026-12-11', body: { rotas: [] }, v: '0' }); assert.ok(q);
assert.equal((await A.fila()).length, 2, 'guardado com o primeiro ainda na rede');
solta(); r = await env; assert.equal(r.enviados, 2); assert.equal((await A.fila()).length, 0); assert.match(chamadas[1].u, /\?v=1$/, 'o segundo parte da versão que o primeiro gerou');
assert.equal(r.feitos[1].body.ent, 2, 'vale o dia calculado pelo servidor');
// fila gravada por versão antiga (sem número)
globalThis.__mem.set('pendentes', JSON.stringify([{ u: 'u1', method: 'DELETE', path: '/dias/m1/2026-12-01' }, { u: 'u2', method: 'DELETE', path: '/dias/m2/2026-12-01' }]));
r = await A.esvaziar('u1'); assert.equal(r.enviados, 1); assert.deepEqual((await A.fila()).map((x) => x.u), ['u2'], 'o envio de outra pessoa continua');
console.log('api: ok');
