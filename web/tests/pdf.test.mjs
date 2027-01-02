// gera PDF/XLSX como motorista e como gestor a partir do app real (checa páginas e abas)
// relógio fixo em 20/12/2026: os dados semeados vão até o dia 20 e o teste não pode depender do dia em que roda
{ const R = Date, off = R.UTC(2026, 11, 20, 15) - R.now(); globalThis.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } }; }
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
import { montarHtml } from './montar.mjs';
import { handle } from '../server/api.js';
import { novoD1 } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';
const TEAM = 'e.cloudflareaccess.com', AUD = 'a', em = criarEmissor(TEAM, AUD);
const rf = globalThis.fetch; globalThis.fetch = async (u, ...r) => String(u).includes('certs') ? new Response(JSON.stringify(em.jwks)) : rf(u, ...r);
const env = { DB: novoD1(new URL('../schema.sql', import.meta.url).pathname), TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, GESTOR_INICIAL: 'g@x.com' };
const call = async (email, m, p, b) => (await handle(new Request('https://a.com' + p, { method: m, headers: { 'x-app': '1', 'cf-access-jwt-assertion': em.emitir(email) }, body: b ? JSON.stringify(b) : undefined }), env)).json();
await call('g@x.com', 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'Alfa', un: 4.5 }, { id: 'eb', nome: 'Beta', un: 5 }] });
const j = (await call('g@x.com', 'POST', '/api/usuarios', { email: 'j@x.com', nome: 'João', motorista: true, emps: ['ea', 'eb'] })).id;
for (let d = 1; d <= 20; d++) await call('j@x.com', 'PUT', `/api/dias/${j}/2026-12-${String(d).padStart(2, '0')}`, { rotas: [{ emp: d % 2 ? 'ea' : 'eb', un: 4.5, ent: 60 + d, fal: 2, ini: '08:00', fim: '13:00' }], gan: (60 + d) * 4.5, desp: [{ cat: 'Combustível', val: 30 }] });
const html = montarHtml();
for (const email of ['g@x.com', 'j@x.com']) {
  const saidas = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://app.exemplo.com/', pretendToBeVisual: true, beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    w.fetch = async (url, o = {}) => { const r = await handle(new Request('https://app.exemplo.com' + url, { method: o.method || 'GET', headers: { ...(o.headers || {}), 'cf-access-jwt-assertion': em.emitir(email) }, body: o.body }), env); return { type: 'basic', status: r.status, ok: r.ok, headers: r.headers, json: () => r.json() } };
    w.URL.createObjectURL = (b) => { saidas.push(b); return 'blob:x' }; w.URL.revokeObjectURL = () => {}; w.scrollTo = () => {};
    w.HTMLAnchorElement.prototype.click = function () { saidas.push(this.download) };
  } });
  const w = dom.window, d = w.document; const add = (s) => { const x = d.createElement('script'); x.textContent = s; d.body.appendChild(x) };
  add(fs.readFileSync(new URL('../public/lib/jspdf.umd.min.js', import.meta.url).pathname, 'utf8')); add(fs.readFileSync(new URL('../public/lib/xlsx.full.min.js', import.meta.url).pathname, 'utf8'));
  await new Promise((r) => setTimeout(r, 200));
  add(`relMonth='2026-12';relTipo='m';relEsc='g';`);
  d.querySelector('#nav [data-v=rel]').click();
  d.querySelector('[data-r=pdf]').click(); await new Promise((r) => setTimeout(r, 300));
  d.querySelector('[data-r=xls]').click(); await new Promise((r) => setTimeout(r, 300));
  { // coluna Bônus logo depois de Ganho no PDF e no Excel; fórmulas apontam para a coluna certa; linhas somam o total
    const gestor = email[0] === 'g', get = (x) => { add(`window.__o=${x}`); return w.__o; };
    add(`window.__R=(()=>{const b0=docs["2026-12-20"],mt=Object.keys(b0)[0];for(let d=1;d<20;d++){const x=JSON.parse(JSON.stringify(b0[mt])),n=60+d;x.rotas[0].emp=d%2?'ea':'eb';x.rotas[0].ent=x.ent=n;x.gan=n*x.rotas[0].un;docs['2026-12-'+String(d).padStart(2,'0')]={[mt]:x}}const e=docs['2026-12-05'][mt];e.rotas[0].bex=7;e.bex=7;e.bonL=[{e:e.rotas[0].emp,m:e.rotas[0].mot,v:12}];e.bonE={[e.rotas[0].emp]:12};e.bon=12;e.gan+=19;rebuild();return relData('m','2026-12',{t:'${gestor ? 'm' : 'g'}',id:mt})})()`);
    const t = JSON.parse(get('JSON.stringify(__R.tabs[0])')), i = t.cab.indexOf('Bônus'); assert.equal(t.cab[i - 1], 'Ganho'); assert.equal(t.linhas[4][i], '19,00'); assert.equal(t.linhas[4][i - 1], '325,00', 'ganho sem o bônus'); assert.equal(t.total[i], '19,00'); assert.ok(t.linhas.every((l) => l.length === t.cab.length) && t.total.length === t.cab.length);
    const ws = JSON.parse(get("JSON.stringify((()=>{const b=XLSX.read(xlsRel(__R),{type:'array',cellFormula:true}).Sheets.Dias;return {A:XLSX.utils.sheet_to_json(b,{header:1}),b}})())")), H = ws.A[0], g = H.indexOf('Ganho'), c = (j, r) => ws.b[String.fromCharCode(65 + j) + r]; assert.equal(H[g + 1], 'Bônus'); assert.ok(!H.some((x) => /automático|manual/.test(x)) && !H.includes(null)); assert.equal(c(g + 1, 6).v, 19); assert.equal(ws.A.at(-1)[g + 1], 19); assert.match(c(g + 1, 6).w || '', /19[.,]00/);
    const lq = H.indexOf('Líquido'); if (gestor) assert.equal(lq, -1); else { assert.equal(H[g + 2], 'Despesas'); assert.equal(c(lq, 6).f, `${String.fromCharCode(65 + g)}6+${String.fromCharCode(65 + g + 1)}6-${String.fromCharCode(65 + g + 2)}6`); assert.ok(Math.abs(c(lq, 6).v - (c(g, 6).v + c(g + 1, 6).v - c(g + 2, 6).v)) < 0.005); }
    const I = JSON.parse(get('JSON.stringify(indRel(__R))')); assert.deepEqual(I.map((b) => b[0]), [gestor ? 'De onde vem o ganho total' : 'De onde vem o líquido', 'Trabalho no período', 'Médias']);
    assert.deepEqual(I[0][1].map((c) => c[0]), ['Ganho sem bônus', 'Bônus', ...(gestor ? [] : ['Ganho total com bônus', 'Despesas'])]); assert.deepEqual(I[1][1].map((c) => c[0]), ['Dias trabalhados', 'Horas trabalhadas', 'Pacotes entregues', 'Insucessos']);
    if (process.env.SALVA && gestor) add("__R.status='A pagar R$ 7.069,00';__R.pago=false");
    if (process.env.SALVA) fs.writeFileSync(`/tmp/rel-${gestor ? 'gestor' : 'motorista'}.pdf`, Buffer.from(w.eval ? get('pdfRel(__R)') : []));
  }
  console.log(email, 'arquivos gerados:', saidas.filter((x) => typeof x === 'string'), '| msg:', d.querySelector('#rmsg').textContent.slice(0, 80));
  assert.ok(saidas.some((x) => /\.pdf$/.test(x))); assert.ok(saidas.some((x) => /\.xlsx$/.test(x)));
}
console.log('relatórios OK nos dois perfis');
process.exit(0);
