// Regressões de sincronização, preço e configuração
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { handle, _limpaLimite } from '../server/api.js';
import { novoD1, comVersao } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';
import { montarHtml } from './montar.mjs';

{ const t0 = Date.now(), real = Date.now; Date.now = () => Date.UTC(2026, 11, 1, 15, 0, 0) + (real() - t0); } // hoje = 2026-12-01
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const TEAM = 'equipe.cloudflareaccess.com', AUD = 'aud123', em = criarEmissor(TEAM, AUD);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, ...r) => String(u).includes('/cdn-cgi/access/certs') ? new Response(JSON.stringify(em.jwks)) : realFetch(u, ...r);
const env = { DB: novoD1(new URL('../schema.sql', import.meta.url).pathname), TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, GESTOR_INICIAL: 'chefe@x.com' };
const call = async (email, method, path, body) => {
  _limpaLimite();
  const r = await handle(new Request('https://app.exemplo.com' + comVersao(env.DB, method, path), { method, headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir(email) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { s: r.status, j: await r.json() };
};
let ok = 0; const T = async (n, f) => { await f(); ok++; console.log('✓', n); };
const HOJE = '2026-12-01', NOME = 'Joaquim Albuquerque de Vasconcelos Figueiredo Neto'; // mais de 40 letras
const G = 'chefe@x.com', M = 'joao@x.com';
await call(G, 'GET', '/api/boot');
const cfg = { empresas: [{ id: 'ea', nome: 'Empresa A', un: 4, regras: [] }] };
await call(G, 'PUT', '/api/config', cfg);
const id = (await call(G, 'POST', '/api/usuarios', { email: M, nome: NOME, motorista: true, emps: ['ea'] })).j.id;
const rota = (ent, ini, fim, extra = {}) => ({ emp: 'ea', ent, fal: 0, par: 1, ini, fim, un: 4, ...extra });
const url = (d, v) => `/api/dias/${id}/${d}` + (v === undefined ? '' : `?v=${encodeURIComponent(v)}`);
const doDia = async (d) => (await call(G, 'GET', `/api/dias?de=${d}&ate=${d}`)).j.dias[0];

await T('configuração: corpo vazio não apaga as empresas', async () => {
  assert.equal((await call(G, 'PUT', '/api/config', {})).j.erro, 'config_invalida');
  assert.equal((await call(G, 'GET', '/api/boot')).j.config.empresas.length, 1);
});
await T('reenvio com nome longo não vira conflito falso', async () => {
  const b = { rotas: [rota(10, '08:00', '10:00')] };
  assert.equal((await call(M, 'PUT', url(HOJE, '0'), b)).s, 200);
  assert.equal((await call(M, 'PUT', url(HOJE, '0'), b)).s, 200);
});
await T('duas gravações ao mesmo tempo: só uma vale', async () => {
  const v = (await doDia(HOJE)).v;
  const r = await Promise.all([11, 12].map((n) => call(M, 'PUT', url(HOJE, v), { rotas: [rota(n, '08:00', '10:00')] })));
  assert.deepEqual(r.map((x) => x.s).sort(), [200, 409]);
  assert.equal((await doDia(HOJE)).dia.ent, r[0].s === 200 ? 11 : 12);
});
await T('remover uma rota não passa o preço dela para a seguinte', async () => {
  const dois = { rotas: [rota(10, '08:00', '10:00', { un: 7 }), rota(20, '11:00', '12:00', { un: 3 })] };
  assert.equal((await call(G, 'PUT', url(HOJE), dois)).s, 200);
  // motorista remove a primeira e, na mesma edição, muda o horário da que ficou
  const r = await call(M, 'PUT', url(HOJE, (await doDia(HOJE)).v), { rotas: [rota(20, '11:30', '12:30', { i0: 1 })] });
  assert.equal(r.j.dia.rotas[0].un, 3); assert.equal(r.j.dia.rotas[0].i0, undefined);
});
await T('recalcular bônus não altera mês fechado', async () => {
  await call(G, 'PUT', url('2026-11-10'), { rotas: [rota(100, '08:00', '10:00')] });
  await call(G, 'PUT', '/api/fechamento/2026-11', { fechado: true });
  await call(G, 'PUT', '/api/config', { empresas: [{ ...cfg.empresas[0], regras: [{ dia: -1, min: 1, tipo: 'fixo', val: 50 }] }] });
  const r = await call(G, 'POST', '/api/recalcular');
  assert.equal(r.j.preservados, 1); assert.equal(r.j.alterados, 1);
  assert.equal((await doDia('2026-11-10')).dia.bon, 0); assert.equal((await doDia(HOJE)).dia.bon, 50);
});

await T('data futura e horário impossível são recusados', async () => {
  const p = (d, r) => call(G, 'PUT', url(d), { rotas: r });
  assert.equal((await p('2026-12-02', [rota(1, '08:00', '09:00')])).j.erro, 'data_futura');
  assert.equal((await p(HOJE, [rota(1, '25:00', '09:00')])).j.erro, 'horario_invalido');
  assert.equal((await p(HOJE, [rota(1, '08:00', '10:75')])).j.erro, 'horario_invalido');
  assert.equal((await p(HOJE, [rota(1, '08:00', '07:00'), rota(1, '08:00', '10:00')])).j.erro, 'jornada_impossivel');
  assert.equal((await p(HOJE, [rota(11, '22:00', '02:00')])).s, 200, 'virar a meia-noite continua valendo');
});

/* ---------- navegador ---------- */
const html = montarHtml();
let falhar = false, rede = true;
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://app.exemplo.com/', pretendToBeVisual: true, beforeParse(w) {
  w.confirm = () => true; w.scrollTo = () => {};
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true }; w.HTMLDialogElement.prototype.close = function () { this.open = false };
  const R = w.Date, base = Date.UTC(2026, 11, 1, 15), t0 = R.now();
  w.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(base + R.now() - t0); } static now() { return base + R.now() - t0; } };
  w.fetch = async (u, o = {}) => {
    if (!rede) throw new TypeError('Failed to fetch');
    if (falhar && o.method === 'PUT' && u.includes('2026-11-28')) return { type: 'basic', status: 500, ok: false, headers: new Headers(), json: async () => ({ erro: 'erro_interno' }) };
    _limpaLimite();
    const r = await handle(new Request('https://app.exemplo.com' + u, { method: o.method || 'GET', headers: { ...(o.headers || {}), 'cf-access-jwt-assertion': em.emitir(M) }, body: o.body }), env);
    return { type: 'basic', status: r.status, ok: r.ok, headers: r.headers, json: () => r.json() };
  };
} });
await new Promise((r) => setTimeout(r, 200));
const run = (src) => { const s = dom.window.document.createElement('script'); s.textContent = `window.__o=(async()=>{${src}})()`; dom.window.document.body.appendChild(s); return dom.window.__o; };

await T('envio recusado: a tela volta ao que o gestor gravou (não sobrescreve depois)', async () => {
  rede = false;
  await run(`await putDia('${HOJE}','${id}',{rotas:[${JSON.stringify(rota(33, '08:00', '10:00'))}],ent:33})`);
  rede = true;
  await call(G, 'PUT', url(HOJE), { rotas: [rota(77, '08:00', '10:00')] });
  await run('await carregar(true)');
  assert.equal(await run(`return docs['${HOJE}']['${id}'].ent`), 77);
  assert.equal(await run('return obMeus().length'), 0);
  assert.equal(await run('return recMeus().length'), 1);
});
await T('erro que se repete no servidor não trava a fila', async () => {
  await call(G, 'POST', '/api/liberacoes', { mot: id, escopo: 'dia', data: '2026-11-29' });
  falhar = true;
  await run(`const l=obAll();l.push({u:eu.id,method:'PUT',path:'/dias/${id}/2026-11-28',body:{rotas:[${JSON.stringify(rota(1, '08:00', '09:00'))}]}},{u:eu.id,method:'PUT',path:'/dias/${id}/2026-11-29',body:{rotas:[${JSON.stringify(rota(2, '08:00', '09:00'))}]}});obSave(l)`);
  for (let i = 0; i < 4; i++) await run('await flush()');
  assert.equal(await run('return obMeus().length'), 2);
  await run('await flush()');
  assert.equal(await run('return obMeus().length'), 0);
  assert.equal((await doDia('2026-11-29')).dia.ent, 2);
  assert.equal(await run(`return recMeus().filter(x=>x.erro==='erro_interno').length`), 1);
});
console.log(`\n${ok} testes de regressão OK`);
process.exit(0);
