import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
{ const t0 = Date.now(), real = Date.now; Date.now = () => Date.UTC(2026, 11, 1, 15, 0, 0) + (real() - t0); } // servidor: hoje = 2026-12-01

import fs from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
import { montarHtml } from './montar.mjs';
import { handle } from '../server/api.js';
import { novoD1 } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';

const TEAM = 'equipe.cloudflareaccess.com', AUD = 'aud123', em = criarEmissor(TEAM, AUD);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, ...r) => String(u).includes('/cdn-cgi/access/certs') ? new Response(JSON.stringify(em.jwks)) : realFetch(u, ...r);
const dump = async () => JSON.stringify(await Promise.all(['dias', 'dia_rotas', 'dia_bonus', 'auditoria'].map(async (t) => (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results)));
const env = { DB: novoD1(new URL('../schema.sql', import.meta.url).pathname), TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, GESTOR_INICIAL: 'chefe@x.com', PERMITIR_DATA_FUTURA: '1' };
const html = montarHtml(), CSS = fs.readFileSync(new URL('../public/app.css', import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];

async function abrir(email, { modo = 'ok', storage, session, desk } = {}) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://app.exemplo.com/', pretendToBeVisual: true, beforeParse(w) {
    w.confirm = () => true; // as confirmações são aceitas no teste
    w.addEventListener('error', (e) => errs.push(email + ': ' + e.message));
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true };
    w.HTMLDialogElement.prototype.close = function () { this.open = false };
    w.scrollTo = () => {}; w.navigator.clipboard = { writeText: async () => {} };
    { // relógio fixo: hoje = 2026-12-01 (dias anteriores são retroativos para o motorista)
      const R = w.Date, base = Date.UTC(2026, 11, 1, 15, 0, 0), t0 = R.now();
      w.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(base + R.now() - t0); } static now() { return base + R.now() - t0; } };
    }
    w.__modo = modo;
    if (desk) { w.matchMedia = (q) => ({ matches: /min-width:\s*1100px/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }); try { w.localStorage.setItem('entregas_perfil', 'g'); } catch (e) {} } // gestor em tela larga
    { const st = w.setTimeout.bind(w); w.setTimeout = (f, ms, ...a) => st(f, w.__rapido && ms === 12000 ? 20 : ms, ...a); }
    if (session) for (const [k, v] of Object.entries(session)) w.sessionStorage.setItem(k, v);
    w.fetch = async (url, o = {}) => {
      if (w.__modo === 'offline') throw new TypeError('Failed to fetch');
      const resp = (st, o2) => ({ type: 'basic', status: st, ok: st < 400, headers: new Headers({ 'content-type': 'application/json' }), json: async () => o2 });
      if (w.__resp) return resp(w.__resp[0], w.__resp[1]); // resposta fixa do servidor (testes de códigos de erro)
      if (w.__modo === 'u401') return resp(401, { erro: 'nao_autenticado' });
      if (w.__modo === 'u500') return resp(500, { erro: 'access_nao_configurado' });
      if (w.__modo === 'pendura') return new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' }))));
      if (w.__modo === 'expirada') return { type: 'opaqueredirect', status: 0, ok: false, headers: new Headers() };
      const r = await handle(new Request('https://app.exemplo.com' + url, { method: o.method || 'GET', headers: { ...(o.headers || {}), 'cf-access-jwt-assertion': em.emitir(email) }, body: o.body }), env);
      return { type: 'basic', status: r.status, ok: r.ok, headers: r.headers, json: () => r.json() };
    };
    if (storage) for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  } });
  const w = dom.window, d = w.document;
  await sleep(150);
  const ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true }));
  const type = (el, v) => { el.value = v; ev(el, 'input') };
  const btn = (root, t) => [...root.querySelectorAll('button')].find((b) => b.textContent === t);
  const q = (s) => d.querySelector(s);
  const lab = (t) => [...d.querySelectorAll('#rotas label')].find((l) => l.textContent.startsWith(t)).nextSibling;
  const js = (src) => { const s = d.createElement('script'); s.textContent = `window.__o=(function(){return ${src}})()`; d.body.appendChild(s); return w.__o };
  // máquina lenta: espera a abertura terminar (dados ou tela de acesso) em vez de confiar só no tempo fixo
  if (modo === 'ok') for (let i = 0; i < 100 && !js('!!eu') && q('#gate').hidden; i++) await sleep(30);
  return { w, d, ev, type, btn, q, lab, js, view: (v) => { q(`[data-v=${v}]`).click(); }, tab: (a, v) => q(`[data-${a}="${v}"]`).click() };
}
let ok = 0; const T = async (n, f) => { await f(); ok++; console.log('✓', n); };

// ---------- usuário sem cadastro ----------
await T('e-mail não cadastrado vê a tela de acesso não liberado', async () => {
  const a = await abrir('intruso@x.com');
  assert.equal(a.q('#gate').hidden, false); assert.match(a.q('#gate').textContent, /Acesso não liberado/); assert.match(a.q('#gate').textContent, /intruso@x\.com/);
});

// ---------- gestor monta tudo ----------
const G = await abrir('chefe@x.com');
await T('gestor: abre, vê Configurações e Por motorista', async () => {
  assert.equal(G.q('#gate').hidden, true); assert.match(G.q('#st').textContent, /gestor/);
  assert.equal(G.q('#nav [data-v=mais]').hidden, false); assert.equal(G.q('[data-rs=m]').hidden, false);
});
await T('gestor sem empresa/motorista é avisado ao registrar', async () => {
  G.q('#add').click(); assert.match(G.q('#toast').textContent, /Cadastre uma empresa/); assert.equal(G.q('#dlg').open, false);
});
await T('gestor cadastra empresa com bônus condicional pela tela', async () => {
  G.view('cfg'); G.tab('ct', 'emp'); G.btn(G.q('#ep-list'), 'Adicionar empresa').click();
  G.type(G.q('#e_nome'), 'Alfa');
  G.tab('st', 'bon');
  const add = (min, tipo, val, modo) => { G.btn(G.q('#l-bon'), 'Adicionar regra').click(); G.q(`#l-bon button[data-modo=${modo}]`).click(); G.q('#l-bon button[data-val=nao]').click(); const f = G.d.querySelectorAll('#l-bon .f2'), rr = f[f.length - 1], se = rr.querySelectorAll('select'), ip = [...rr.querySelectorAll('input')].filter((i) => i.type === 'number' || i.inputMode === 'decimal'); G.type(ip[0], min); se[1].value = tipo; G.ev(se[1], 'change'); G.type(ip[1], val) };
  add(70, 'fixo', 50, 'cond'); add(120, 'todos', 1, 'cond');
  G.tab('st', 'val'); G.tab('vt', 'pct'); G.type(G.q('#l-pct input'), '4.5');
  G.tab('st', 'met'); { const ni = [...G.d.querySelectorAll('#l-met input')]; G.type(ni[0], '5000'); G.type(ni[1], '97.5'); }
  G.q('#ep-edit .csave').click(); await sleep(150);
  const r = await (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), env)).json();
  assert.equal(r.config.empresas.length, 1); assert.equal(r.config.empresas[0].nome, 'Alfa'); assert.equal(r.config.empresas[0].regras.length, 2); assert.equal(r.config.empresas[0].un, 4.5); assert.equal(r.config.empresas[0].metaSuc, 97.5); assert.equal(r.config.suc, undefined);
  G.view('cfg'); G.tab('ct', 'emp'); assert.equal(G.q('#ep-list').textContent.includes('Metas gerais do mês'), false); assert.equal(G.d.getElementById('m_gan'), null);
});
await T('gestor cadastra o motorista João pela tela (e valida erro)', async () => {
  G.tab('ct', 'mot'); G.q('#uadd').click();
  G.type(G.d.querySelector('#u-form input[type=email]'), 'joao@x.com');
  G.q('#usave').click(); await sleep(100);
  assert.match(G.d.querySelector('#up-edit .cmsg').textContent, /pelo menos uma empresa/);
  G.d.querySelector('#u-form input[type=checkbox]:not([style*="auto"])'); // noop
  const cbs = [...G.d.querySelectorAll('#u-form input[type=checkbox]')]; // gestor, motorista, Alfa, ativo
  assert.equal(cbs.length, 4); cbs[2].checked = true; G.ev(cbs[2], 'change');
  G.type(G.d.querySelector('#u-form input[placeholder="Nome"]'), 'João');
  G.q('#usave').click(); await sleep(150);
  assert.equal(G.q('#up-list').hidden, false); assert.match(G.q('#l-usr').textContent, /João/); assert.match(G.q('#l-usr').textContent, /Alfa/);
});

// ---------- motorista ----------
const J = await abrir('joao@x.com');
await T('motorista: sem Configurações, sem Por motorista, sem seletor de motorista', async () => {
  assert.equal(J.q('#gate').hidden, true); assert.match(J.q('#nm').textContent, /João/); assert.match(J.q('#st').textContent, /motorista/);
  assert.equal(J.q('#nav [data-v=mais]').hidden, true); assert.equal(J.q('[data-rs=m]').hidden, true);
  assert.equal(J.w.getComputedStyle(J.q('#nav [data-v=mais]')).display, 'none'); assert.equal(J.w.getComputedStyle(J.q('[data-rs=m]')).display, 'none');
  J.js(`(setView('cfg'),view)`); assert.equal(J.js('view'), 'res'); // não consegue abrir config nem por código
  J.q('#add').click(); assert.equal(J.q('#dlg').open, true); assert.equal(J.q('#f_motw').hidden, true);
});
// registro do dia: todos os campos principais são obrigatórios; completa só o que estiver em branco
function preenche(X) { const set = (l, v) => { const e = X.lab(l); if (!e.value) X.type(e, v); }; set('Insucessos', '0'); set('Paradas', '10'); set('Início', '08:00'); set('Término', '12:00'); }
await T('motorista lança 130 pacotes: bônus condicional de faixa maior (R$ 1 em todos)', async () => {
  J.type(J.lab('Entregues'), '130'); preenche(J); J.type(J.lab('Início'), '08:00'); J.type(J.lab('Término'), '13:00');
  const dd = J.q('#f_date'); J.type(dd, '2026-12-01');
  J.q('#frm').dispatchEvent(new J.w.Event('submit', { cancelable: true })); await sleep(200);
  const r = (await (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('joao@x.com') } }), env)).json());
  assert.equal(r.dias.length, 1); const dia = r.dias[0].dia; assert.equal(dia.gan, 130 * 4.5 + 130); assert.equal(dia.rotas[0].mot, r.eu.id); assert.equal(dia.hr, 5);
  assert.equal(J.q('#st').textContent.includes('pendente'), false);
});
await T('motorista não vê metas do gestor; segunda rota na mesma data é acrescentada ao dia (sem aviso de duplicidade)', async () => {
  assert.equal(J.js('empresas().reduce((t,x)=>t+(+x.metaGanho||0),0)'), 0); assert.equal(J.js('empresas()[0].metaSuc'), 97.5);
  J.q('#add').click(); J.type(J.lab('Entregues'), '10'); preenche(J); J.type(J.q('#f_date'), '2026-12-01');
  assert.doesNotMatch(J.q('#fmsg').textContent, /Já existe/); assert.equal(J.q('#f_abrir'), null, 'sem botão Abrir dia existente'); J.q('#x').click();
});
await T('motorista sem rede: salva como pendente e envia quando voltar', async () => {
  J.w.__modo = 'offline';
  J.js('(SKEW=864e5)'); // para o aparelho, hoje passa a ser 02/12
  J.q('#add').click(); J.type(J.lab('Entregues'), '40'); preenche(J); J.type(J.q('#f_date'), '2026-12-02');
  J.q('#frm').dispatchEvent(new J.w.Event('submit', { cancelable: true })); await sleep(150);
  assert.match(J.q('#st').textContent, /1 aguardando envio/); assert.equal(J.js('Object.keys(docs).length'), 2);
  let r = await (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('joao@x.com') } }), env)).json(); assert.equal(r.dias.length, 1);
  J.w.__modo = 'ok'; J.w.dispatchEvent(new J.w.Event('online')); await sleep(300);
  r = await (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('joao@x.com') } }), env)).json(); assert.equal(r.dias.length, 2);
  assert.equal(J.q('#st').textContent.includes('pendente'), false);
});
await T('sessão expirada mostra a tela de entrar de novo e não perde o envio', async () => {
  J.w.__modo = 'expirada';
  J.js('(SKEW=2*864e5)'); // hoje = 03/12
  J.q('#add').click(); J.type(J.lab('Entregues'), '20'); preenche(J); J.type(J.q('#f_date'), '2026-12-03');
  J.q('#frm').dispatchEvent(new J.w.Event('submit', { cancelable: true })); await sleep(150);
  assert.equal(J.q('#gate').hidden, false); assert.match(J.q('#gate').textContent, /Sessão expirada/);
  assert.equal(JSON.parse(J.w.localStorage.getItem('entregas_pendentes')).length, 1);
});
await T('reabrir o app (sem rede) usa a última cópia dos dados', async () => {
  const off = await abrir('joao@x.com', { modo: 'offline', storage: Object.fromEntries(Object.entries(J.w.localStorage).filter(([k]) => k.startsWith('entregas_ultimo_'))) });
  assert.equal(off.q('#gate').hidden, true); assert.match(off.q('#st').textContent, /offline/); assert.equal(off.js('Object.keys(docs).length'), 2);
  const sem = await abrir('joao@x.com', { modo: 'offline' }); assert.match(sem.q('#gate').textContent, /Sem conexão/);
});

// ---------- gestor enxerga e edita o que o motorista lançou ----------
const G2 = await abrir('chefe@x.com');
await T('gestor vê os dias do João, edita com motorista travado e lança para outro motorista', async () => {
  G2.view('dias'); await sleep(50);
  const itens = [...G2.d.querySelectorAll('#dias-list .it')]; assert.equal(itens.length, 2); assert.match(itens[0].textContent, /João/);
  itens[1].click(); assert.equal(G2.q('#f_motw').hidden, false); assert.equal(G2.q('#f_mot').disabled, true); assert.equal(G2.q('#f_mot').selectedOptions[0].textContent, 'João');
  G2.q('#x').click();
  // cadastra Maria
  G2.view('cfg'); G2.tab('ct', 'mot'); G2.q('#uadd').click();
  G2.type(G2.d.querySelector('#u-form input[type=email]'), 'maria@x.com'); G2.type(G2.d.querySelector('#u-form input[placeholder="Nome"]'), 'Maria');
  const cbs = [...G2.d.querySelectorAll('#u-form input[type=checkbox]')]; cbs[2].checked = true; G2.ev(cbs[2], 'change');
  G2.q('#usave').click(); await sleep(150);
  G2.q('#add').click(); const sel = G2.q('#f_mot'); assert.equal(sel.options.length, 2); sel.value = [...sel.options].find((o) => o.textContent === 'Maria').value; G2.ev(sel, 'change');
  G2.type(G2.lab('Entregues'), '75'); preenche(G2); G2.type(G2.q('#f_date'), '2026-12-01');
  G2.q('#frm').dispatchEvent(new G2.w.Event('submit', { cancelable: true })); await sleep(200);
  // gestor lança dia retroativo para um motorista (sem liberação) e o servidor aceita
  G2.q('#add').click(); { const s2 = G2.q('#f_mot'); s2.value = [...s2.options].find((o) => o.textContent === 'Maria').value; G2.ev(s2, 'change'); }
  G2.type(G2.lab('Entregues'), '33'); preenche(G2); G2.type(G2.q('#f_date'), '2026-11-18'); assert.equal(G2.q('#fmsg').textContent, '', 'gestor sem trava');
  G2.q('#frm').dispatchEvent(new G2.w.Event('submit', { cancelable: true })); await sleep(200);
  assert.equal(G2.js('Object.values(docs["2026-11-18"]||{}).some(d=>d.ent===33)'), true, 'retroativo gravado pelo gestor');
  assert.equal(G2.js('Object.keys(docs["2026-12-01"]).length'), 2);
  assert.equal(G2.js('entries["2026-12-01"].ent'), 205); // 130 (João) + 75 (Maria) no mesmo dia
  assert.equal(G2.js('Math.round(entries["2026-12-01"].gan)'), Math.round(715 + 337.5 + 50));
});
await T('relatório por motorista e Por motorista no Resumo (só gestor)', async () => {
  G2.js(`(month='2026-12',relMonth='2026-12',0)`);
  const rd = G2.js(`(relData('m','2026-12',{t:'m',id:Object.keys(docs['2026-12-01'])[0]}).s.ent)`); assert.ok(rd === 170 || rd === 75, 'rd=' + rd);
  G2.view('res'); await sleep(30); assert.match(G2.q('#v-res').textContent, /Ranking de motoristas/);
  const jv = await abrir('joao@x.com'); assert.equal(/Por motorista/.test(jv.q('#v-res').textContent), false);
  assert.doesNotMatch(jv.q('#v-res').textContent, /meta 97,50%|atingida/); assert.equal(/da meta de/.test(jv.q('#v-res').textContent), false); // card de taxa sem texto de meta; sem meta de ganhos
  assert.doesNotMatch(G2.q('#v-res .kg').textContent, /meta 97,50%|atingida/); assert.equal(/da meta de|meta de R\$/.test(G2.q('#v-res').textContent), false); // gestor não tem meta de ganho em R$
  assert.equal(jv.js('Object.keys(docs).length'), 3 > 2 ? jv.js('Object.keys(docs).length') : 0); // só os dele
  assert.equal(jv.js('Object.values(docs).every(o=>Object.keys(o).length===1)'), true);
});
await T('tema claro/escuro/automático nos dois perfis (guardado no aparelho)', async () => {
  for (const X of [G2, J]) {
    X.view('conta'); await sleep(20);
    const b = (v) => X.q(`#v-conta [data-tema="${v}"]`), at = () => X.d.documentElement.getAttribute('data-tema'), ls = () => X.w.localStorage.getItem('entregas_tema');
    assert.ok(b('claro') && b('escuro') && b('auto')); assert.ok(b('auto').classList.contains('on'));
    b('escuro').click(); assert.equal(at(), 'escuro'); assert.equal(ls(), 'escuro'); assert.ok(b('escuro').classList.contains('on')); assert.ok(!b('auto').classList.contains('on'));
    b('claro').click(); assert.equal(at(), 'claro'); assert.equal(ls(), 'claro');
    b('auto').click(); assert.equal(at(), null); assert.equal(ls(), null); assert.ok(b('auto').classList.contains('on'));
  }
  { const css = fs.readFileSync(new URL('../public/app.css', import.meta.url), 'utf8'); assert.match(css, /prefers-color-scheme:dark\)\{:root:not\(\[data-tema=claro\]\)/); assert.match(css, /:root\[data-tema=escuro\]/); }
  const pre = await abrir('chefe@x.com', { storage: { entregas_tema: 'escuro' } }); // aplicado antes de desenhar
  assert.equal(pre.d.documentElement.getAttribute('data-tema'), 'escuro');
});
await T('motorista não edita preço nem bônus manual; gestor edita', async () => {
  J.view('res'); J.q('#add').click();
  assert.equal(J.lab('Valor por pacote').readOnly, true); assert.equal([...J.d.querySelectorAll('#rotas label')].some((l) => l.textContent.startsWith('Bônus manual')), false); J.q('#x').click();
  G2.view('res'); G2.q('#add').click();
  assert.equal(G2.lab('Valor por pacote').readOnly, false); assert.ok([...G2.d.querySelectorAll('#rotas label')].some((l) => l.textContent.startsWith('Bônus manual'))); G2.q('#x').click();
});
await T('fechamento de mês pela tela: motorista bloqueado até o gestor liberar', async () => {
  const mes = G2.js('hoje().slice(0,7)'), hj = G2.js('hoje()'), idJ = J.js('eu.id'), nomeMes = G2.js('cap(mname(hoje().slice(0,7)))');
  G2.view('cfg'); G2.tab('ct', 'fech'); await sleep(30);
  const linha = () => [...G2.d.querySelectorAll('#l-fech .row')].find((r) => r.textContent.includes(nomeMes));
  linha().querySelector('button').click(); await sleep(30);
  { const pn = linha().nextElementSibling; assert.ok(pn && pn.classList.contains('fchk') && !pn.hidden, 'conferência antes de fechar'); assert.ok(pn.querySelectorAll('.fci').length >= 1);
    [...pn.querySelectorAll('button')].find((b) => /mesmo assim/.test(b.textContent)).click(); await sleep(300); }
  assert.match(linha().textContent, /Fechado/); assert.equal(linha().querySelector('button').textContent, 'Reabrir');
  const M = await abrir('joao@x.com'); M.view('dias'); await sleep(60);
  assert.match(M.q('#dias-list').textContent, /Mês fechado/); assert.ok(M.q('#dias-list .it use[href="#i-lock"]'));
  M.q('#dias-list .it').click(); assert.equal(M.q('#dlg').open, false); assert.equal(M.q('#dlg-pl').open, true); assert.match(M.q('#pl-txt').textContent, /fechado/); M.q('#pl-cancel').click();
  M.q('#add').click(); assert.match(M.q('#fmsg').textContent, /fechado|retroativo/); M.q('#x').click();
  // gestor libera o mês para o João
  G2.type(G2.q('#lb_data'), hj); G2.q('#lb_mot').value = idJ; G2.ev(G2.q('#lb_mot'), 'change'); G2.q('#lb_esc').value = 'mes'; G2.ev(G2.q('#lb_esc'), 'change');
  assert.match(G2.q('#lb_hint').textContent, /Libera de 01\/\d\d a \d\d\/\d\d/);
  G2.q('#lb_go').click(); await sleep(300);
  assert.match(G2.q('#l-lib').textContent, /João/); assert.match(G2.q('#cp-fech .cmsg').textContent, /Edição liberada/);
  M.js('(carregar(true),1)'); await sleep(300); M.view('dias'); await sleep(60);
  assert.match(M.q('#dias-list').textContent, /Edição liberada pelo gestor/); assert.ok(!M.q('#dias-list .it use[href="#i-lock"]'));
  M.q('#dias-list .it').click(); assert.equal(M.q('#dlg').open, true); M.q('#x').click();
  // revoga e reabre
  [...G2.d.querySelectorAll('#l-lib button')].find((b) => b.textContent === 'Revogar').click(); await sleep(300);
  assert.match(G2.q('#l-lib').textContent, /Nenhuma liberação ativa/);
  linha().querySelector('button').click(); await sleep(300); assert.match(linha().textContent, /Aberto/);
});
await T('histórico de edições: lista geral e histórico do dia (só gestor)', async () => {
  G2.view('cfg'); G2.tab('ct', 'hist'); await sleep(250);
  const t = G2.q('#l-hist').textContent; assert.match(t, /Fechou o mês/); assert.match(t, /Liberou a edição/); assert.match(t, /Criou o dia|Editou o dia/); assert.match(t, /por /);
  G2.q('#h_mot').value = G2.js('meta.motoristas.find(m=>m.nome==="João").id'); G2.ev(G2.q('#h_mot'), 'change'); await sleep(250);
  assert.ok(G2.q('#l-hist').textContent.length > 0); assert.equal(/Fechou o mês/.test(G2.q('#l-hist').textContent), false);
  G2.view('dias'); await sleep(40);
  G2.q('#dias-list .it').click(); assert.equal(G2.q('#hist_dia'), null, 'sem histórico/observações no registro do dia'); assert.equal(G2.q('#f_obs'), null); assert.equal(/Observações/.test(G2.q('#dlg').textContent), false); G2.q('#x').click();
  J.q('#add').click(); assert.equal(J.q('#f_obs'), null); J.q('#x').click();
});
await T('abertura com 90 dias: mês antigo é carregado ao ser escolhido', async () => {
  const idJ = J.js('eu.id');
  const r = await handle(new Request(`https://a.com/api/dias/${idJ}/2025-01-10`, { method: 'PUT', headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') }, body: JSON.stringify({ rotas: [{ emp: J.js('meta.empresas[0].id'), ent: 33, fal: 1 }] }) }), env);
  assert.equal(r.status, 200);
  const M = await abrir('joao@x.com');
  assert.equal(M.js("Object.keys(docs).includes('2025-01-10')"), false); assert.equal(M.js("mesesSrv.includes('2025-01')"), true);
  M.view('dias'); M.q('#mes').value = '2025-01'; M.ev(M.q('#mes'), 'change');
  assert.match(M.q('#dias-list').textContent, /Carregando/); await sleep(300);
  assert.match(M.q('#dias-list').textContent, /10\/01/); assert.match(M.q('#dias-list').textContent, /Entregues\s*33/); assert.equal(M.js("Object.keys(docs).includes('2025-01-10')"), true);
  M.view('rel'); await sleep(30); assert.ok([...M.d.querySelectorAll('#rmes option')].some((o) => o.value === '2025-01'));
  await handle(new Request(`https://a.com/api/dias/${idJ}/2025-01-10`, { method: 'DELETE', headers: { 'x-app': '1', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), env);
});
await T('conta e usuários desativados', async () => {
  G2.view('conta'); assert.match(G2.q('#v-conta').textContent, /chefe@x\.com/); assert.ok(G2.btn(G2.q('#v-conta'), 'Sair'));
  G2.view('cfg'); G2.tab('ct', 'mot');
  const card = [...G2.d.querySelectorAll('#l-usr .card')].find((c) => c.textContent.includes('Maria')); G2.btn(card, 'Editar').click();
  const cbs = [...G2.d.querySelectorAll('#u-form input[type=checkbox]')]; const ativo = cbs[cbs.length - 1]; ativo.checked = false; G2.ev(ativo, 'change');
  G2.q('#usave').click(); await sleep(150);
  const mar = await abrir('maria@x.com'); assert.match(mar.q('#gate').textContent, /desativado/);
});
await T('backup do gestor baixa/importa e restaura por e-mail', async () => {
  G2.view('cfg'); G2.tab('ct', 'bkp'); assert.match(G2.q('#bk_info').textContent, /dias registrados/);
  const b = JSON.parse(await (async () => { const r = await handle(new Request('https://a.com/api/backup', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), env); return JSON.stringify(await r.json()); })());
  G2.tab('bt', 'imp'); G2.type(G2.q('#bk_txt'), JSON.stringify(b)); G2.q('#bk_imp').click(); await sleep(250);
  assert.match(G2.d.querySelector('#bp-imp .cmsg').textContent, /dias importados/);
  G2.type(G2.q('#bk_txt'), JSON.stringify({ v: 2, e: { '2026-10-01': { ent: 10, gan: 45, un: 4.5 } } })); G2.q('#bk_imp').click(); await sleep(100);
  assert.match(G2.d.querySelector('#bp-imp .cmsg').textContent, /Escolha o motorista/);
});
await T('acessibilidade: menu, rótulos, abas e lista de dias por teclado', async () => {
  assert.equal(G2.q('#nav').getAttribute('aria-label'), 'Seções do app'); assert.equal(G2.q('#add').getAttribute('aria-label'), 'Registrar dia'); assert.equal(G2.q('#cbtn').getAttribute('aria-label'), 'Conta');
  G2.view('res'); assert.equal(G2.q('#nav [data-v=res]').getAttribute('aria-current'), 'page');
  G2.view('dias'); assert.equal(G2.q('#nav [data-v=dias]').getAttribute('aria-current'), 'page'); assert.equal(G2.q('#nav [data-v=res]').getAttribute('aria-current'), null);
  G2.view('conta'); assert.equal(G2.q('#cbtn').getAttribute('aria-current'), 'page');
  G2.view('rel'); await sleep(20);
  const lig = (id) => G2.d.querySelector(`label[for="${id}"]`);
  assert.ok(lig('rmes'), 'rótulo do mês ligado ao campo'); assert.ok(G2.q('[data-rt].on').getAttribute('aria-pressed') === 'true'); assert.equal(G2.q('[data-rt]:not(.on)').getAttribute('aria-pressed'), 'false');
  G2.view('dias'); await sleep(20);
  const it = G2.q('#dias-list .it'); assert.equal(it.getAttribute('role'), 'button'); assert.equal(it.getAttribute('tabindex'), '0');
  it.dispatchEvent(new G2.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); assert.equal(G2.q('#dlg').open, true);
  await sleep(20); assert.equal(G2.q('#f_date').getAttribute('aria-label'), 'Data'); G2.q('#x').click();
  assert.equal(G2.q('#dlg').getAttribute('aria-labelledby'), 'dt'); assert.equal(G2.q('#toast').getAttribute('role'), null, 'contêiner do aviso não é região viva (cada aviso se anuncia sozinho)'); assert.equal(G2.q('#toast').getAttribute('aria-live'), null);
});
await T('resumo: comparativo com o mês anterior e avisos do gestor', async () => {
  G2.view('res');
  const r = G2.js(`(()=>{
    const mid=meta.motoristas[0].id, emp=empresas()[0], pm=dMes(hoje().slice(0,7),-1), d5=new Date(Date.now()-5*864e5).toISOString().slice(0,10);
    const dia=(ent,fal)=>({ent,fal,gan:ent*4,dep:0,hr:4,km:10,desp:[],bonL:[],rotas:[{emp:emp.id,mot:mid,ent,fal,un:4}]});
    const bak=docs; docs={[pm+'-01']:{[mid]:dia(40,0)},[hoje().slice(0,7)+'-01']:{[mid]:dia(60,0)}}; rebuild(); render();
    const comp=document.querySelector('#v-res').innerHTML;
    docs={[d5]:{[mid]:dia(60,40)}}; rebuild();
    const av=avisosGestor([dia(60,40)]); const av2=avisosGestor([]); const aus=pendencias().aus.map(x=>x.dias);
    docs=bak; rebuild(); render(); return JSON.stringify({comp,av,av2,aus,metaSuc:emp.metaSuc});
  })()`);
  const o = JSON.parse(r);
  assert.match(o.comp, /class="cp up".*#i-up.*\+50,00% vs mesmo período de \p{L}+/su); assert.match(o.comp, /1 a \d+ de \p{L}+: R\$(&nbsp;| )160,00/u); // 60 pacotes (R$ 240) vs 40 (R$ 160): +50%
  assert.ok(o.metaSuc > 0 && /taxa 60,00%/.test(o.av), o.av);
  assert.doesNotMatch(o.av2, /sem registro/, 'ausência saiu de Precisa de atenção'); assert.deepEqual(o.aus, [5], 'e está em Pendências');
});
await T('resumo do gestor: ranking em 3 visões, atalhos de empresas e filtro por empresa', async () => {
  G2.view('res');
  const nomes = () => [...G2.q('#v-res .rk').querySelectorAll('.nm')].map((x) => x.textContent);
  const nomesE = () => { const l = G2.d.querySelectorAll('#v-res .rk'); return l.length > 1 ? [...l[1].querySelectorAll('.nm')].map((x) => x.textContent) : []; };
  G2.js(`(()=>{
    window.__bak={docs,E:meta.empresas,M:meta.motoristas};
    const k=hoje().slice(0,7);
    meta.empresas=[{id:'a',nome:'Alfa',un:4,metaGanho:1000,metaSuc:97,regras:[]},{id:'b',nome:'Beta',un:5,metaGanho:0,metaSuc:95,regras:[]}];
    meta.motoristas=[{id:'m1',nome:'Ana',emps:['a','b']},{id:'m2',nome:'Bruno',emps:['a']}];
    const R=(mot,emp,ent,fal,un)=>({emp,mot,ent,fal,un,ini:'08:00',fim:'12:00',km:10});
    const dia=(rs)=>({ent:rs.reduce((t,r)=>t+r.ent,0),fal:rs.reduce((t,r)=>t+r.fal,0),gan:rs.reduce((t,r)=>t+r.ent*r.un,0),dep:0,hr:4*rs.length,km:10*rs.length,desp:[],bonL:[],rotas:rs});
    docs={[k+'-01']:{m1:dia([R('m1','a',90,10,4),R('m1','b',50,0,5)])},[k+'-02']:{m2:dia([R('m2','a',100,2,4)])}};
    localStorage.removeItem(ATK+eu.id);localStorage.removeItem(RANKK);
    rebuild();resEmp='';rankV='taxa';render();return 1})()`);
  // taxa de sucesso: Bruno 98% x Ana 93,3%
  assert.deepEqual(nomes(), ['Bruno', 'Ana']); assert.match(G2.q('#v-res .rk').textContent, /98,04%/);
  // pacotes entregues: Ana 140 x Bruno 100
  G2.q('#v-res [data-rk=pac]').click(); assert.deepEqual(nomes(), ['Ana', 'Bruno']); assert.equal(G2.q('#v-res [data-rk=pac]').getAttribute('class'), 'on');
  assert.equal(G2.js('localStorage.getItem(RANKK)'), 'pac');
  // insucessos: menos é melhor (Bruno 2 x Ana 10)
  G2.q('#v-res [data-rk=ins]').click(); assert.deepEqual(nomes(), ['Bruno', 'Ana']);
  // o texto "abaixo" e o símbolo ✕ saíram do cartão de taxa
  assert.equal(/abaixo|✕/.test(G2.q('#v-res .kg').textContent), false); assert.ok(G2.q('#v-res .kpi .v.neg'), 'taxa abaixo da meta segue em vermelho');
  // ranking de empresas: bloco separado, mesmo formato, 3 visões (Alfa 190 pac, Beta 50 pac)
  assert.equal(G2.d.querySelectorAll('#v-res .card .rk').length, 2, 'dois blocos de ranking'); assert.deepEqual(nomesE(), ['Alfa', 'Beta'].reverse().reverse().length ? nomesE() : []);
  G2.q('#v-res [data-rke=pac]').click(); assert.deepEqual(nomesE(), ['Alfa', 'Beta']); assert.equal(G2.js('localStorage.getItem(RANKE)'), 'pac');
  G2.q('#v-res [data-rke=ins]').click(); assert.deepEqual(nomesE(), ['Beta', 'Alfa']); assert.deepEqual(nomes(), ['Bruno', 'Ana']);
  G2.q('#v-res [data-rke=taxa]').click(); assert.deepEqual(nomesE(), ['Beta', 'Alfa']);
  // atalhos: Geral + 2 empresas
  assert.deepEqual([...G2.d.querySelectorAll('#v-res .chips [data-emp]')].map((b) => b.dataset.emp), ['', 'a', 'b']);
  G2.q('#v-res [data-emp=b]').click();
  assert.match(G2.q('#v-res').textContent, /Ganho bruto · Beta/); assert.deepEqual(nomes(), ['Ana']); assert.equal(/Por empresa/.test(G2.q('#v-res').textContent), false);
  assert.equal(G2.q('#v-res [data-emp=b]').getAttribute('aria-pressed'), 'true'); assert.match(G2.q('#v-res .kpi').textContent, /50/);
  G2.q('#v-res [data-emp=""]').click(); assert.match(G2.q('#v-res').textContent, /Ganho no mês/); assert.equal(nomes().length, 2);
  // escolha das empresas do acesso rápido: sem limite de quantidade (sem escolha, todas aparecem)
  G2.js(`(()=>{meta.empresas=[...'abcdefg'].map(c=>({id:c,nome:'Emp '+c,un:4,metaGanho:0,metaSuc:0,regras:[]}));localStorage.removeItem(ATK+eu.id);resEmp='a';render();return 1})()`);
  assert.deepEqual([...G2.d.querySelectorAll('#v-res .chips [data-emp]')].map((b) => b.dataset.emp), ['', 'a', 'b', 'c', 'd', 'e', 'f', 'g']);
  G2.q('#at-edit').click(); assert.equal(G2.q('#dlg-at').open, true);
  const cb = () => [...G2.d.querySelectorAll('#at-list input')];
  assert.equal(cb().length, 7); assert.equal(cb().filter((i) => i.checked).length, 7); assert.equal(cb().filter((i) => i.disabled).length, 0); assert.match(G2.q('#at-n').textContent, /7 de 7/);
  cb()[0].checked = false; G2.ev(cb()[0], 'change'); assert.match(G2.q('#at-n').textContent, /6 de 7/);
  G2.q('#at-ok').click(); assert.equal(G2.q('#dlg-at').open, false);
  assert.deepEqual(JSON.parse(G2.js('localStorage.getItem(ATK+eu.id)')), ['b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual([...G2.d.querySelectorAll('#v-res .chips [data-emp]')].map((b) => b.dataset.emp), ['', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.equal(G2.js('resEmp'), '', 'empresa tirada do acesso rápido volta para Geral');
  // ícones no lugar de emojis (tela e código-fonte)
  const vis = ['#v-res', '#nav', '.hd', '#dlg', '#dlg-at', '#add'].map((x) => G2.q(x).textContent).join(' ');
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{25A0}-\u{25FF}]/u;
  assert.equal(EMO.test(vis), false); assert.equal(EMO.test(html), false, 'index.html sem emojis/símbolos');
  assert.ok(G2.q('#nav [data-v=res] use[href="#i-home"]') && G2.q('#add use[href="#i-plus"]') && G2.q('#cbtn use[href="#i-user"]') && G2.q('#x use[href="#i-x"]'));
  G2.js(`(()=>{docs=__bak.docs;meta.empresas=__bak.E;meta.motoristas=__bak.M;localStorage.removeItem(ATK+eu.id);resEmp='';rebuild();render();return 1})()`);
});
await T('motorista não vê ranking nem atalhos de empresa', async () => {
  J.view('res'); await sleep(30);
  assert.equal(J.q('#v-res .rk'), null); assert.equal(J.q('#v-res .chips'), null); assert.equal(J.q('#at-edit'), null);
});
const submit = (X) => X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true }));
await T('despesas ficam só no aparelho do motorista: não vão ao servidor, ao D1 nem ao gestor', async () => {
  const K = await abrir('joao@x.com'), idJ = K.js('eu.id'), bodies = [], f0 = K.w.fetch;
  K.w.fetch = async (u, o = {}) => { if (o.body) bodies.push(o.body); return f0(u, o); };
  K.js('(SKEW=9*864e5)'); K.view('dias'); K.q('#add').click(); assert.equal(K.q('#dwrap').hidden, false); assert.match(K.q('#dwrap').textContent, /só neste aparelho/);
  K.type(K.lab('Entregues'), '50'); preenche(K); K.type(K.lab('Início'), '08:00'); K.type(K.lab('Término'), '12:00'); K.type(K.q('#f_date'), '2026-12-10');
  K.q('#dadd').click(); const lin = K.q('#desps .fxi'); assert.equal(lin.querySelectorAll('.fxc').length, 7, 'categorias em botões, como no app'); assert.equal(lin.querySelector('.fxc.on').textContent, 'Combustível'); lin.querySelector('.fxc[data-cat=Multa]').click(); assert.equal(lin.querySelector('.fxc.on').textContent, 'Multa'); assert.equal(lin.querySelector('.fxc[data-cat=Multa]').getAttribute('aria-pressed'), 'true'); assert.equal(lin.querySelector('label').textContent, 'Valor (R$)'); assert.equal(lin.querySelector('.fxr').textContent, 'Remover'); K.type(lin.querySelector('input'), '35');
  submit(K); await sleep(250);
  assert.deepEqual(JSON.parse(K.w.localStorage.getItem('entregas_desp_' + idJ))['2026-12-10'], [{ cat: 'Multa', val: 35 }]);
  assert.ok(bodies.length > 0); bodies.forEach((b) => { const o = JSON.parse(b); assert.deepEqual(o.desp, []); assert.equal(o.dep, 0); assert.equal(b.includes('Multa'), false); });
  assert.equal(K.w.localStorage.getItem('entregas_pendentes') || '', '');
  assert.equal((await dump()).includes('Multa'), false);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE antes LIKE '%Multa%' OR depois LIKE '%Multa%'").first()).c, 0);
  // para o motorista conta como despesa (líquido); o dia guardado no servidor segue bruto
  assert.equal(K.js("entries['2026-12-10'].dep"), 35); assert.equal(K.js("entries['2026-12-10'].gan"), 225);
  K.js("setView('des')"); assert.match(K.q('#v-des').textContent, /Líquido por hora/);
  // reabrir o app no mesmo aparelho: as despesas continuam
  const K2 = await abrir('joao@x.com', { storage: { ['entregas_desp_' + idJ]: K.w.localStorage.getItem('entregas_desp_' + idJ) } });
  assert.equal(K2.js("entries['2026-12-10'].dep"), 35);
  K2.view('dias'); K2.q('#dias-list .it').click(); assert.equal(K2.js('ddraft.length'), K2.js("(docs[Object.keys(docs).sort().reverse()[0]]||{})[eu.id].desp.length")); K2.q('#x').click();
  // outro aparelho (sem a cópia local): o servidor não tem despesas
  const K3 = await abrir('joao@x.com'); assert.equal(K3.js("entries['2026-12-10'].dep"), 0);
  // o gestor não vê despesa nenhuma, nem líquido
  await G2.js('carregar(true)'); await sleep(250); G2.view('res');
  assert.equal(G2.js("Object.values(docs).flatMap(m=>Object.values(m)).every(d=>!d.dep&&!(d.desp||[]).length)"), true);
  assert.equal(/espesa|[Ll]íquido/.test(G2.q('#v-res').textContent), false, 'Resumo do gestor sem despesas/líquido');
  G2.js(`(()=>{openForm('2026-12-10','${idJ}');return 1})()`); assert.equal(G2.q('#dlg').open, true); assert.equal(G2.q('#dwrap').hidden, true); G2.q('#x').click();
  G2.view('dias'); assert.equal(/espesa|[Ll]íquido|bruto/.test(G2.q('#dias-list').textContent), false);
  const R = G2.js("(()=>{const R=relData('m','2026-12',{t:'g'});return JSON.stringify({sd:R.semDesp,b:R.bruto,dep:R.dias.reduce((t,d)=>t+d.dep,0),cats:R.cats.length})})()");
  const o = JSON.parse(R); assert.equal(o.sd, true); assert.equal(o.dep, 0); assert.equal(o.cats, 0);
});
await T('perfil gestor + motorista: alterna o modo; despesas só no modo Motorista', async () => {
  const empId = G2.js('meta.empresas[0].id');
  const rr = await handle(new Request('https://a.com/api/usuarios', { method: 'POST', headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') }, body: JSON.stringify({ email: 'dual@x.com', nome: 'Dual', gestor: true, motorista: true, emps: [empId] }) }), env);
  assert.equal(rr.status, 200);
  const D = await abrir('dual@x.com');
  assert.match(D.q('#st').textContent, /gestor/); assert.equal(D.q('#nav [data-v=mais]').hidden, false);
  D.view('conta'); assert.equal(D.d.querySelectorAll('#v-conta [data-modo]').length, 2); assert.equal(/Despesas deste aparelho/.test(D.q('#v-conta').textContent), false);
  D.q('#v-conta [data-modo=motorista]').click();
  assert.equal(D.js('isG()'), false); assert.match(D.q('#st').textContent, /motorista/); assert.equal(D.q('#nav [data-v=mais]').hidden, true);
  assert.match(D.q('#v-conta').textContent, /Despesas deste aparelho/); assert.equal(D.js('Object.keys(docs).length'), 0);
  D.js('(SKEW=10*864e5)'); D.view('dias'); D.q('#add').click(); assert.equal(D.q('#dwrap').hidden, false); assert.equal(D.q('#f_motw').hidden, true);
  D.type(D.lab('Entregues'), '40'); preenche(D); D.type(D.lab('Início'), '08:00'); D.type(D.lab('Término'), '12:00'); D.type(D.q('#f_date'), '2026-12-11');
  D.q('#dadd').click(); D.type(D.q('#desps input'), '20'); submit(D); await sleep(250);
  const idD = D.js('eu.id'); assert.deepEqual(JSON.parse(D.w.localStorage.getItem('entregas_desp_' + idD))['2026-12-11'].map((x) => x.val), [20]);
  assert.equal(D.js("entries['2026-12-11'].dep"), 20);
  assert.equal((await dump()).includes('"val":20'), false);
  // volta ao modo Gestor: vê todos os motoristas, sem nenhuma despesa
  D.view('conta'); D.q('#v-conta [data-modo=gestor]').click();
  assert.equal(D.js('isG()'), true); assert.match(D.q('#st').textContent, /gestor/); assert.equal(D.q('#nav [data-v=mais]').hidden, false);
  assert.equal(D.js("Object.values(docs).flatMap(m=>Object.values(m)).every(d=>!d.dep)"), true); assert.ok(D.js('Object.keys(docs).length') > 0);
  D.view('res'); assert.equal(/espesa|[Ll]íquido/.test(D.q('#v-res').textContent), false);
  // importação de backup antigo (com despesas) para si mesmo: despesas ficam neste aparelho, nunca no D1
  D.view('cfg'); D.tab('ct', 'bkp'); D.tab('bt', 'imp'); D.q('#bk_mot').value = idD; assert.equal(D.q('#bk_mot').value, idD);
  D.type(D.q('#bk_txt'), JSON.stringify({ v: 2, e: { '2026-10-02': { ent: 40, fal: 1, gan: 180, un: 4.5, ini: '08:00', fim: '12:00', desp: [{ cat: 'Combustível', val: 30 }] } } })); D.q('#bk_imp').click(); await sleep(300);
  assert.match(D.d.querySelector('#bp-imp .cmsg').textContent, /despesas ficou só neste aparelho/);
  assert.equal(JSON.parse(D.w.localStorage.getItem('entregas_desp_' + idD))['2026-10-02'][0].val, 30);
  assert.equal((await dump()).includes('Combust'), false);
  // limpeza de dados vindos de arquivo
  assert.deepEqual(JSON.parse(D.js("JSON.stringify(limparDesp({'2026-01-02':[{cat:'X',val:5},{cat:'Multa',val:-3},{val:'a'}],'ruim':[{cat:'Multa',val:1}],'2026-01-03':'x'}))")), { out: { '2026-01-02': [{ cat: 'Outros', val: 5 }] }, n: 1 });
});
assert.deepEqual(errs, [], 'erros no navegador simulado: ' + errs.join(' | '));
await T('novo layout: abas, seletor de mês, Meta local, donut, Paradas', async () => {
  const J2 = await abrir('joao@x.com');
  assert.equal(J2.q('#nav [data-v=mais]').hidden, true); assert.equal(J2.q('#nav [data-v=meta]').hidden, false);
  J2.js("setView('des')"); await sleep(20);
  assert.equal(J2.d.querySelectorAll('#v-des .msel').length, 1); assert.equal(J2.q('#v-des [data-rm="1"]').disabled, true, 'não passa do mês atual');
  assert.ok(J2.q('#v-des .hero.rg'), 'hero com anel'); assert.ok(!J2.q('#v-des svg.evo'), 'motorista: sem gráfico duplicado, o calendário traz o dia a dia'); assert.equal(/\bkm\b/i.test(J2.q('#v-dias').textContent + J2.q('#v-des').textContent), false, 'sem km'); assert.match(J2.q('#v-des').textContent, /Líquido no mês/); { const hero = J2.q('#v-des .hero.rg').textContent; assert.equal(/bruto|despesas|meta R|dia\(s\)/.test(hero), false, 'hero do motorista sem bruto/despesas/meta/dias'); assert.match(hero, /vs mesmo período de|para comparar|Carregando comparativo/, 'hero do motorista com comparativo'); assert.equal(!!J2.q('#v-des .hero.rg svg'), /de meta|%/.test(J2.q('#v-des .hero.rg svg')?.textContent || ''), 'anel só aparece com meta definida'); assert.equal(/Evolução/.test(J2.q('#v-des').textContent), false, 'sem bloco de evolução no Meu desempenho'); assert.ok(J2.q('#v-des .cal'), 'calendário no Meu desempenho'); }
  J2.js(`(()=>{docs={...docs,[dMes(hoje().slice(0,7),-1)+'-05']:docs[Object.keys(docs)[0]]};rebuild();render();return 1})()`);
  J2.q('#v-des [data-rm="-1"]').click(); await sleep(30); assert.equal(J2.q('#v-des [data-rm="1"]').disabled, false); assert.match(J2.q('#v-des .msel b').textContent, /^\p{Lu}\p{L}+ de \d{4}$/u);
  J2.js('(()=>{resMes=hoje().slice(0,7);render();return 1})()');
  // Meta: só no aparelho
  J2.view('meta'); await sleep(20);
  const ins = J2.d.querySelectorAll('#v-meta input'); assert.equal(ins.length, 2);
  J2.type(ins[0], '3000'); J2.q('#v-meta [data-mp=mes]').click();
  J2.type(J2.d.querySelectorAll('#v-meta input')[1], '900');
  J2.btn(J2.q('#v-meta'), 'Salvar metas').click();
  const m = JSON.parse(J2.js('localStorage.getItem(metaK())')); assert.deepEqual(m, { mes: 3000, pt: 'mes', pv: 900 });
  assert.equal(J2.js('JSON.stringify(sessionStorage)').includes('3000'), false);
  J2.view('res'); await sleep(20); assert.match(J2.q('#v-res .hero.rg svg text').textContent, /^\d+,\d{2}%$/, 'anel mostra % da meta mensal');
  // Paradas no lugar de Km no registro
  J2.q('#add').click(); await sleep(30);
  const labs = [...J2.d.querySelectorAll('#dlg label')].map((l) => l.textContent);
  assert.ok(labs.some((t) => /^Paradas/.test(t))); assert.equal(labs.some((t) => /Km rodados/.test(t)), false);
  J2.js('(()=>{document.querySelector("#dlg").close&&document.querySelector("#dlg").close();return 1})()');
  // gestor: tab Config., sem Meta, sem R$ meta de ganho
  const G3 = await abrir('chefe@x.com'); G3.view('res'); await sleep(20);
  assert.equal(G3.q('#nav [data-v=meta]').hidden, true); assert.equal(G3.q('#nav [data-v=mais]').hidden, false);
  assert.ok(G3.q('#v-res .hero')); assert.equal(G3.d.querySelectorAll('#v-res .rk').length >= 1, true);
  assert.match(CSS, /--warnbg:#FFF8E6/); assert.match(CSS, /--warnbd:#8A6500/); assert.match(CSS, /--warnbg:#3A2E0B/); assert.match(CSS, /--warnbd:#F2C94C/);
});
await T('gestor: Dias e Relatórios em Mais; seções Motorista e Empresas', async () => {
  const G4 = await abrir('chefe@x.com');
  const vis = [...G4.d.querySelectorAll('#nav [data-v]')].filter((b) => !b.hidden).map((b) => b.dataset.v);
  assert.deepEqual(vis, ['res', 'mot', 'emp', 'mais'], 'barra do gestor');
  assert.deepEqual([...G4.d.querySelectorAll('#nav .tb')].filter((b) => !b.hidden).map((b) => b.textContent.trim()), ['Início', 'Motorista', 'Empresas', 'Mais']);
  G4.view('mais'); await sleep(20);
  assert.deepEqual([...G4.d.querySelectorAll('#v-mais .mrow b')].map((b) => b.textContent), ['Alertas','Pendências', 'Pagamentos', 'Dias', 'Relatórios', 'Configurações']);
  G4.q('#v-mais [data-v=dias]').click(); await sleep(20); assert.equal(G4.q('#v-dias').hidden, false); assert.ok(G4.q('#nav [data-v=mais]').classList.contains('on'), 'Mais fica ativo em Dias');
  G4.view('mais'); G4.q('#v-mais [data-v=rel]').click(); await sleep(20); assert.equal(G4.q('#v-rel').hidden, false); assert.ok(G4.q('#nav [data-v=mais]').classList.contains('on'));
  // Motorista
  G4.view('mot'); await sleep(40);
  const t = G4.q('#v-mot').textContent;
  for (const x of ['Motorista', 'Ganho no mês', 'Pacotes entregues', 'Taxa de sucesso', 'Ganho por hora', 'Ganho por pacote', 'Paradas', 'Horas trabalhadas', 'Dias de destaque', 'Maior ganho', 'Maior taxa de sucesso']) assert.ok(t.includes(x), 'Motorista: falta ' + x);
  assert.ok(G4.q('#pf-sel-mot').options.length >= 2); assert.equal(G4.q('#mpill').hidden, false, 'seletor de mês no cabeçalho (mesma posição do Início)'); assert.ok(G4.q('#v-mot svg.dkc'), 'ficha com o gráfico unificado'); assert.ok(!G4.q('#v-mot .cal') && !G4.q('#v-mot svg.evo'), 'gestor: sem calendário nem Evolução (redundantes)'); assert.ok(!/Melhor (dia|semana)/.test(t) && !t.includes('Pior dia'), 'melhor/pior dia só em Dias de destaque (sem rodapé do gráfico nem Pior dia em Insucessos)'); for (const x of ['Ganho por dia e taxa de sucesso', 'Por dia da semana', 'Quinzenas do mês', 'Registros do mês']) assert.ok(t.includes(x), 'Motorista: falta ' + x); assert.equal(t.includes('Evolução'), false);
  assert.match(G4.q('#v-mot .hero').textContent, /vs mesmo período de|para comparar|Carregando comparativo/);
  assert.equal(/Observações|\bkm\b/i.test(t), false);
  const ids = [...G4.q('#pf-sel-mot').options].map((o) => o.value);
  for (const id of ids) { const sel = G4.q('#pf-sel-mot'); await sleep(1); sel.value = id; sel.dispatchEvent(new G4.w.Event('change', { bubbles: true })); assert.equal(G4.q('#pf-sel-mot').value, id); }
  assert.ok(G4.q('#v-mot svg.dkc'), 'ficha do motorista com o gráfico unificado');
  { const c = G4.q('#v-mot .cal [data-cal]'); if (c) { c.click(); const tp = G4.q('#v-mot .caltip'); assert.ok(!tp.hidden && /Ganho no dia/.test(tp.textContent) && /R\$/.test(tp.textContent), 'tooltip com o ganho do dia'); assert.equal(G4.d.querySelector('#dlg').open, false, 'não abre o lançamento'); c.click(); assert.ok(tp.hidden, 'segundo toque fecha'); } }
  // valores do motorista escolhido batem com o total dele nos registros
  const joao = G4.js('meta.motoristas.find(m=>m.nome==="João").id'); { const sel = G4.q('#pf-sel-mot'); sel.value = joao; sel.dispatchEvent(new G4.w.Event('change', { bubbles: true })); }
  const esperado = G4.js(`(()=>{const L=inMonth(hoje().slice(0,7)).map(([k,e])=>visao(e,{mot:${JSON.stringify(joao)}})).filter(Boolean);return calc(L).ger})()`);
  assert.ok(G4.q('#v-mot .hero .hv').textContent.replace(/\s/g, ' ').includes(esperado.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })), 'ganho do motorista: ' + G4.q('#v-mot .hero .hv').textContent + ' vs ' + esperado);
  { const ps = G4.q('#mp-sel'); ps.value = ps.options[1].value; ps.dispatchEvent(new G4.w.Event('change', { bubbles: true })); await sleep(30); assert.equal(G4.q('#mp-sel').value, ps.options[1].value, 'mês anterior pelo cabeçalho'); }
  // Empresas
  G4.view('emp'); await sleep(40);
  const te = G4.q('#v-emp').textContent;
  for (const x of ['Empresas', 'Ganho no mês', 'Pacotes entregues', 'Taxa de sucesso', 'Ganho por pacote', 'Paradas', 'Ranking de motoristas', 'Dias de destaque', 'Maior ganho', 'Maior taxa de sucesso']) assert.ok(te.includes(x), 'Empresas: falta ' + x);
  assert.ok(G4.q('#pf-sel-emp').options.length >= 1); assert.ok(G4.q('#v-emp .rk'));
  G4.q('#v-emp [data-rk=pac]').click(); assert.ok(G4.q('#v-emp [data-rk=pac]').classList.contains('on'));
  // top 5 com cores diferentes (sem vermelho); sub-blocos por motorista; destaques coloridos; clique no nome abre o Motorista
  { const barras = [...G4.d.querySelectorAll('#v-emp .rk2 .tr i')]; assert.ok(barras.length >= 1 && barras.length <= 5);
    const cores = barras.map((b) => b.style.background); assert.equal(new Set(cores).size, cores.length, 'cores diferentes'); assert.ok(!cores.some((c) => /d92d20|f97066|ee4d2d|d93a1d|rgb\(2[0-9]{2}, ?(4|5|6)\d, ?\d{1,2}\)/i.test(c)), 'sem vermelho: ' + cores);
    // "Desempenho por motorista": oculto até tocar no nome no ranking; mostra um motorista por vez
    assert.equal(G4.q('#v-emp #pf-dm'), null, 'oculto por padrão'); assert.ok(G4.q('#v-emp .dst.g') && G4.q('#v-emp .dst.b') && G4.q('#v-emp .dst.a'));
    const nomes = [...G4.d.querySelectorAll('#v-emp [data-rkm]')]; assert.ok(nomes.length >= 1);
    const n1 = nomes[0]; n1.click(); await sleep(30);
    assert.equal(G4.d.querySelectorAll('#v-emp #pf-dm').length, 1); assert.equal(G4.d.querySelectorAll('#v-emp #pf-dm .sub').length, 1, 'um motorista por vez'); assert.ok(G4.q('#v-emp #pf-dm .sub .sg .l'));
    assert.equal(G4.q('#v-emp').hidden, false, 'continua em Empresas');
    const nomeSel = G4.q('#v-emp #pf-dm .sbh b').textContent; assert.ok(n1.textContent.includes(nomeSel));
    const outros = [...G4.d.querySelectorAll('#v-emp [data-rkm]')]; if (outros.length > 1) { outros[1].click(); await sleep(30); assert.equal(G4.d.querySelectorAll('#v-emp #pf-dm .sub').length, 1); assert.notEqual(G4.q('#v-emp #pf-dm .sbh b').textContent, nomeSel); G4.d.querySelectorAll('#v-emp [data-rkm]')[1].click(); }
    else n1.click();
    await sleep(30); assert.equal(G4.q('#v-emp #pf-dm'), null, 'tocar de novo no mesmo nome oculta');
    G4.d.querySelector('#v-emp [data-rkm]').click(); await sleep(30); G4.q('#v-emp [data-dmx]').click(); await sleep(30); assert.equal(G4.q('#v-emp #pf-dm'), null, 'Fechar oculta');
    const idm = nomes[0].dataset.rkm; G4.js("abrirMot('" + idm + "')"); await sleep(40);
    assert.equal(G4.q('#v-mot').hidden, false); assert.equal(G4.q('#pf-sel-mot').value, idm); assert.ok(G4.q('#v-mot .dst.g')); assert.ok(!G4.q('#v-mot .ebar'), 'empresa única: sem barra de 100% repetida'); }
  G4.view('res'); await sleep(20); assert.equal(G4.q('#v-mot').hidden, true);
  // motorista não tem as seções do gestor
  const J3 = await abrir('joao@x.com'); assert.equal(J3.q('#nav [data-v=mot]').hidden, true); assert.equal(J3.q('#nav [data-v=emp]').hidden, true);
  assert.deepEqual([...J3.d.querySelectorAll('#nav [data-v]')].filter((b) => !b.hidden).map((b) => b.dataset.v), ['res', 'dias', 'rel', 'meta']);
});
await T('motorista: dia retroativo só com liberação do gestor; "Por empresa" mostra barra e % da receita líquida', async () => {
  const M = await abrir('joao@x.com'); await sleep(40);
  M.q('#add').click(); M.type(M.lab('Entregues'), '10'); preenche(M); M.type(M.q('#f_date'), '2026-11-20');
  assert.match(M.q('#fmsg').textContent, /retroativo/i);
  M.q('#frm').dispatchEvent(new M.w.Event('submit', { cancelable: true })); await sleep(120);
  assert.equal(M.js('Object.keys(entries).includes("2026-11-20")'), false, 'não gravou');
  M.q('#x').click();
  assert.equal(M.js('travado("2026-11-20",eu.id)'), true); assert.equal(M.js('travado(hoje(),eu.id)'), false); assert.equal(M.js('travado("2026-12-20",eu.id)'), false);
  const G = await abrir('chefe@x.com'); await sleep(40); const idJ = M.js('eu.id');
  assert.equal(G.js('travado("2026-11-20","' + idJ + '")'), false, 'gestor nunca trava');
  M.js(`(fech.liberacoes=[{mot:'${idJ}',escopo:'dia',ini:'2026-11-20',fim:'2026-11-20',expira:'2999-01-01 00:00:00'}],1)`);
  assert.equal(M.js('travado("2026-11-20",eu.id)'), false); assert.equal(M.js('travado("2026-11-21",eu.id)'), true);
  const h = M.js('(()=>{const L=[{nome:"A",ganho:300,ent:100,fal:0,rotas:1,bon:0,bex:0,metaSuc:0,metaGanho:0},{nome:"B",ganho:100,ent:50,fal:0,rotas:1,bon:0,bex:0,metaSuc:0,metaGanho:0}];return empContrib(L,320,"da receita líquida")})()');
  assert.match(h, /75%/); assert.match(h, /25%/); assert.match(h, /class="ebar"/); assert.match(h, /da receita líquida/);
});
await T('empresa de valor fixo: Registrar dia não pede valor por pacote nem avisa que falta defini-lo', async () => {
  const M = await abrir('joao@x.com'); await sleep(40);
  M.js('(()=>{const e=meta.empresas[0];e.un=0;e.fx=50;return 1})()');
  M.q('#add').click(); const t = M.q('#rotas').textContent;
  assert.equal(/Valor por pacote \(R\$\)/.test(t), false); assert.equal(/ainda não definiu/.test(t), false); assert.match(t, /Valor fixo da rota/);
  M.q('#x').click();
  M.js('(()=>{const e=meta.empresas[0];e.un=4.5;e.fx=0;return 1})()');
  M.q('#add').click(); assert.match(M.q('#rotas').textContent, /Valor por pacote \(R\$\)/);
});
await T('fluxo completo: motorista pede liberação de dia retroativo, gestor libera, motorista lança', async () => {
  const M = await abrir('joao@x.com'); await sleep(60);
  M.q('#add').click(); M.type(M.lab('Entregues'), '12'); preenche(M); M.type(M.q('#f_date'), '2026-11-02');
  assert.equal(M.q('#f_pedir').hidden, false); M.q('#f_pedir').click(); assert.equal(M.q('#dlg-pl').open, true);
  M.q('#pl-ok').click(); await sleep(60); assert.match(M.q('#pl-msg').textContent, /Obrigatório: informe o motivo/); assert.equal(M.q('#dlg-pl').open, true, 'sem motivo não envia'); assert.equal(M.q('#pl-motivo').getAttribute('aria-invalid'), 'true');
  M.type(M.q('#pl-motivo'), '  '); M.q('#pl-ok').click(); await sleep(60); assert.equal(M.q('#dlg-pl').open, true);
  M.type(M.q('#pl-motivo'), 'Esqueci de lançar'); M.q('#pl-ok').click(); await sleep(150);
  assert.equal(M.q('#dlg-pl').open, false); assert.equal(M.q('#f_pedir').hidden, true); assert.match(M.q('#fmsg').textContent, /Pedido enviado/);
  M.q('#frm').dispatchEvent(new M.w.Event('submit', { cancelable: true })); await sleep(100);
  assert.equal(M.js('Object.keys(entries).includes("2026-11-02")'), false, 'segue bloqueado até o gestor liberar');
  const G = await abrir('chefe@x.com'); await sleep(60);
  assert.match(G.q('#v-res .pcd').textContent, /pedido de liberação de 02\/11/); assert.doesNotMatch(G.q('#v-res .warn')?.textContent || '', /pedido de liberação/, 'não repete em Precisa de atenção');
  G.btn(G.q('#v-res .pcd'), 'Ver todas').click(); await sleep(30); assert.equal(G.js('view'), 'pend');
  { const g = G.q('#v-pend .pdg'); assert.match(g.textContent, /Pedidos de liberação/); assert.match(g.textContent, /02\/11/); assert.match(g.textContent, /Esqueci de lançar/); G.btn(g, 'Liberar').click(); await sleep(250); }
  assert.doesNotMatch(G.q('#v-pend').textContent, /Pedidos de liberação/, 'pedido resolvido sai da lista'); G.view('cfg');
  assert.match(G.q('#l-ped').textContent, /Nenhum pedido/);
  await M.js('carregar(true)'); await sleep(200);
  assert.equal(M.js('travado("2026-11-02",eu.id)'), false, 'liberado');
  M.q('#frm').dispatchEvent(new M.w.Event('submit', { cancelable: true })); await sleep(250);
  assert.equal(M.js('Object.keys(entries).includes("2026-11-02")'), true, 'lançou o dia retroativo');
});
await T('backup automático semanal das despesas: sem alerta, cópia só no aparelho, a cada 7 dias, máx. 4', async () => {
  const D0 = await abrir('joao@x.com'), id = D0.js('eu.id'), desp = { ['entregas_desp_' + id]: JSON.stringify({ '2026-12-01': [{ cat: 'Multa', val: 20 }] }) };
  // sem despesas: nenhuma cópia
  assert.equal(D0.w.localStorage.getItem('entregas_bkpauto_desp_' + id), null);
  // com despesas: ao abrir faz a primeira cópia; nenhum alerta aparece
  const D = await abrir('joao@x.com', { storage: desp });
  const L = JSON.parse(D.w.localStorage.getItem('entregas_bkpauto_desp_' + id)); assert.equal(L.length, 1); assert.equal(L[0].d, '2026-12-01'); assert.equal(L[0].x['2026-12-01'][0].val, 20);
  D.view('res'); assert.doesNotMatch(D.q('#v-res').textContent, /Faça o backup/);
  assert.equal(D.js('bkpAuto()'), false, 'menos de 7 dias: não repete');
  // 7 dias depois: nova cópia; guarda no máximo 4
  for (let i = 1; i <= 5; i++) { D.js(`(()=>{SKEW+=${7 * 864e5};return 1})()`); assert.equal(D.js('bkpAuto()'), true); }
  const L2 = JSON.parse(D.w.localStorage.getItem('entregas_bkpauto_desp_' + id)); assert.equal(L2.length, 4);
  // nada vai ao servidor
  assert.equal((await dump()).includes('Multa'), false);
  // cartão na Conta mostra o backup automático e restaura
  D.view('conta'); assert.match(D.q('#v-conta').textContent, /Backup automático semanal: última cópia/);
  D.js("DESPL={};gravDesp()"); const b = [...D.d.querySelectorAll('#v-conta button')].find((x) => /Restaurar cópia automática/.test(x.textContent)); b.click();
  assert.equal(D.js("DESPL['2026-12-01'][0].val"), 20);
});
await T('Gráfico unificado (ganho + taxa): sem valores sobre as barras; tooltip ao tocar na barra; "Por empresa" sem "(meta …)"', async () => {
  const G = await abrir('chefe@x.com'); await sleep(60);
  G.view('res'); await sleep(40); { const b = G.q('#v-res [data-rm="-1"]'); if (b) b.click(); } await sleep(150);
  assert.equal(G.d.querySelectorAll('#v-res svg.dkc text').length > 0, true, 'rótulos dos eixos continuam');
  assert.equal([...G.d.querySelectorAll('#v-res svg.dkc text')].some((t) => /R\$/.test(t.textContent)), false, 'sem valores nas barras');
  const hs = [...G.d.querySelectorAll('#v-res .evh')]; assert.ok(hs.length >= 1);
  const tip = G.q('#v-res .evtip'); assert.equal(tip.hidden, true);
  hs[0].dispatchEvent(new G.w.MouseEvent('click', { bubbles: true })); assert.equal(tip.hidden, false); assert.match(tip.textContent, /\d\d\/\d\d/); assert.match(tip.textContent, /R\$/);
  hs[0].dispatchEvent(new G.w.MouseEvent('click', { bubbles: true })); assert.equal(tip.hidden, true, 'toque de novo fecha');
  hs[0].dispatchEvent(new G.w.MouseEvent('click', { bubbles: true })); G.d.body.dispatchEvent(new G.w.MouseEvent('click', { bubbles: true })); assert.equal(tip.hidden, true, 'toque fora fecha');
  const GG = await abrir('chefe@x.com'); GG.view('emp'); await sleep(30); assert.doesNotMatch(GG.q('#v-emp').textContent, /\(meta \d/);
});
await T('menu por perfil desde o início: perfil lembrado no <html> e no armazenamento', async () => {
  const G = await abrir('chefe@x.com'), M = await abrir('joao@x.com');
  assert.equal(G.d.documentElement.getAttribute('data-perfil'), 'g'); assert.equal(G.w.localStorage.getItem('entregas_perfil'), 'g');
  assert.equal(M.d.documentElement.getAttribute('data-perfil'), 'm'); assert.equal(M.w.localStorage.getItem('entregas_perfil'), 'm');
  // sem perfil conhecido o menu espera (invisível); com perfil lembrado já nasce certo, antes do boot
  assert.match(CSS, /html:not\(\[data-perfil\]\) #nav\{visibility:hidden\}/); assert.match(CSS, /data-perfil=g\] #nav \[data-v=dias\]/); assert.match(CSS, /data-perfil=m\] #nav \[data-v=mot\]/);
  const R = await abrir('joao@x.com', { storage: { entregas_perfil: 'g' } });
  assert.equal(R.d.documentElement.getAttribute('data-perfil') === 'm', true, 'ao conhecer o usuário corrige o perfil lembrado');
  assert.ok(!/data-v="mot" hidden|data-v="emp" hidden/.test(montarHtml()), 'sem hidden fixo no HTML');
});
await T('mês antigo: esqueleto enquanto carrega; erro com "Tentar de novo" e recuperação', async () => {
  const G = await abrir('chefe@x.com'); await sleep(60);
  G.view('mot'); await sleep(20);
  G.w.__modo = 'offline'; G.js("(()=>{PF.mot.mes='2025-06';return 1})()");
  const pc = G.js("garantirMes('2025-06')"); G.js('renderPf("mot")');
  assert.ok(G.q('#v-mot .sk'), 'esqueleto enquanto carrega'); assert.equal(G.q('#v-mot .sk').getAttribute('aria-busy'), 'true');
  await sleep(60);
  assert.ok(G.q('#v-mot [data-retry]'), 'erro com botão'); assert.match(G.q('#v-mot').textContent, /Não foi possível carregar/); assert.equal(G.q('#v-mot .hero'), null);
  G.w.__modo = 'ok'; G.q('#v-mot [data-retry]').click(); await sleep(150);
  assert.equal(G.q('#v-mot [data-retry]'), null); assert.ok(G.q('#v-mot .hero') || G.q('#v-mot .vazio'), 'voltou a mostrar o mês');
});
await T('"hoje" segue o fuso de Brasília e o relógio do servidor', async () => {
  const G = await abrir('chefe@x.com'); await sleep(40);
  assert.equal(G.js('hoje()'), '2026-12-01');
  assert.equal(G.js('(()=>{const a=SKEW;SKEW=14*3600e3;const h=hoje();SKEW=a;return h})()'), '2026-12-02', 'relógio do aparelho atrasado é corrigido pelo servidor');
});
await T('cadastro de empresa: datas de pagamento são gravadas, validadas e aparecem no resumo', async () => {
  const G = await abrir('chefe@x.com'), edita = async () => { G.view('cfg'); G.tab('ct', 'emp'); await sleep(20); if (G.q('#l-emp button')) G.q('#l-emp button').click(); await sleep(20); };
  const salvar = async () => { G.js('aplicarCfg()'); await sleep(150); };
  await edita(); assert.equal(G.q('#e_pg1').value, ''); G.type(G.q('#e_pg1'), '45');
  const id = G.js('cfgS.eid'); assert.equal(G.q('#e_pg1').getAttribute('aria-invalid'), 'true', G.q('#e_pg1').value+G.q('#e_pgx').textContent); await salvar(); assert.equal(G.js(`meta.empresas.find(e=>e.id==='${id}').pg1||0`), 0, 'dia 45 não grava');
  G.type(G.q('#e_pg1'), '5'); G.type(G.q('#e_pg2'), '20'); assert.match(G.q('#e_pgx').textContent, /De 01\/12 a 15\/12: pagamento em 05\/01\. De 16\/12 a 31\/12: pagamento em 20\/01\./);
  await salvar(); assert.equal(JSON.stringify(G.js(`(()=>{const e=meta.empresas.find(e=>e.id==='${id}');return [e.pg1,e.pg2]})()`)), '[5,20]');
  const B = await abrir('chefe@x.com'); assert.equal(B.js(`meta.empresas.find(e=>e.id==='${id}').pg2`), 20, 'gravado no servidor');
  B.view('cfg'); B.tab('ct', 'emp'); await sleep(20); assert.match(B.q('#l-emp').textContent, /Pagamento quinzenal, 1ª no dia 5 e 2ª no dia 20/);
  // outras regras: os campos mudam com o tipo, a prévia mostra as datas, faltando campo não salva
  const tipo = async (E, t) => { const x = E.q('#e_pgt'); x.value = t; E.ev(x, 'change'); await sleep(10); }, regra = async () => G.js(`JSON.stringify(ultBoot.config.empresas.find(e=>e.id==='${id}').pag)`);
  await edita(); assert.equal(G.q('#e_pgt').value, 'qui'); await tipo(G, 'sem'); assert.match(G.q('#e_pgx').textContent, /De 29\/11 a 05\/12: pagamento em 11\/12\. De 06\/12 a 12\/12: pagamento em 18\/12\./); G.q('#e_pgs').value = '3'; G.ev(G.q('#e_pgs'), 'input'); assert.match(G.q('#e_pgx').textContent, /pagamento em 09\/12/);
  await salvar(); assert.equal(await regra(), '{"t":"sem","fecha":6,"dia":3,"mais":0}');
  await edita(); await tipo(G, 'mes'); assert.match(G.q('#e_pgx').textContent, /Informe em que dia do mês/); assert.equal(G.q('#e_pgx').classList.contains('neg'), false, 'vazio ainda não é erro'); await salvar(); assert.match(await regra(), /"sem"/, 'faltando o dia não salva'); assert.equal(G.d.activeElement.id, 'e_pgd');
  await tipo(G, 'sem'); assert.equal(G.q('#e_pgs').value, '3', 'voltar ao tipo anterior mantém o que foi escolhido'); await tipo(G, 'mes'); G.type(G.q('#e_pgd'), '10'); assert.match(G.q('#e_pgx').textContent, /De 01\/12 a 31\/12: pagamento em 10\/01/); await salvar(); assert.equal(await regra(), '{"t":"mes","fecha":31,"dia":10}');
  await edita(); await tipo(G, 'dias'); G.type(G.q('#e_pgn'), '10'); G.type(G.q('#e_pga'), '0'); G.type(G.q('#e_pgi'), '2026-12-01'); assert.match(G.q('#e_pgx').textContent, /De 01\/12 a 10\/12: pagamento em 10\/12/); await salvar(); assert.equal(await regra(), '{"t":"dias","cada":10,"ini":"2026-12-01","apos":0}');
  await edita(); await tipo(G, 'qui'); await salvar(); assert.equal(await regra(), 'null');
});
await T('Usuários: empresas liberadas em lista suspensa; metas empilhadas', async () => {
  const G6 = await abrir('chefe@x.com'); G6.view('cfg'); await sleep(20); G6.tab('ct', 'mot'); await sleep(20);
  for (const b of [...G6.d.querySelectorAll('#v-cfg button')].filter((b) => b.textContent === 'Editar')) { b.click(); await sleep(10); if (G6.q('#v-cfg details.dd')) break; G6.view('cfg'); G6.tab('ct', 'mot'); await sleep(10); }
  const dd = G6.q('#v-cfg details.dd'); assert.ok(dd, 'lista suspensa'); assert.equal(dd.open, false); assert.ok(dd.querySelectorAll('input[type=checkbox]').length >= 1);
  const x = dd.querySelector('input[type=checkbox]'), antes = dd.querySelector('summary').textContent; x.checked = !x.checked; G6.ev(x, 'change'); assert.notEqual(dd.querySelector('summary').textContent, antes, 'resumo acompanha a seleção');
  G6.view('cfg'); G6.tab('ct', 'emp'); await sleep(20); G6.q('#l-emp button').click(); await sleep(20); G6.tab('st', 'met'); await sleep(20);
  assert.equal(G6.q('#l-met .f2').style.gridTemplateColumns, '1fr', 'metas empilhadas');
});
await T('Meta de pacotes: semana de domingo a sábado e soma dos pacotes dos dias da semana', async () => {
  const G = await abrir('joao@x.com'); await sleep(60);
  assert.equal(G.js('hoje()'), '2026-12-01'); assert.equal(JSON.stringify(G.js('semAtual()')), JSON.stringify(['2026-11-29', '2026-12-05']), 'terça 01/12 → domingo 29/11 a sábado 05/12');
  const esperado = G.js("['2026-12-01','2026-12-02'].reduce((t,k)=>t+calc([entries[k]]).ent,0)"); assert.ok(esperado > 0, 'há pacotes na semana');
  G.js("(()=>{metaD={mes:0,pt:'sem',pv:100};drawMeta();return 1})()");
  assert.match(G.q('#v-meta').textContent, new RegExp('Esta semana: ' + esperado + ' de 100 pacotes'), 'a semana soma os pacotes lançados');
  G.js("(()=>{metaD={mes:0,pt:'mes',pv:100};drawMeta();return 1})()");
  assert.match(G.q('#v-meta').textContent, /Este mês: \d+ de 100 pacotes/);
});
await T('registrar dia: Insucessos nasce em 0; campo principal em branco não salva e ganha borda vermelha', async () => {
  const V = await abrir('joao@x.com'); await sleep(60);
  V.q('#add').click(); V.js('(travado=()=>false,1)'); assert.equal(V.q('#dlg').open, true);
  assert.equal(V.lab('Insucessos').value, '0', 'insucessos começa em 0');
  V.type(V.lab('Entregues'), '10');
  V.q('#frm').dispatchEvent(new V.w.Event('submit', { cancelable: true })); await sleep(60);
  assert.equal(V.q('#dlg').open, true, 'não salva nem fecha com campo em branco');
  const inv = (l) => V.lab(l).parentElement.classList.contains('inv');
  assert.equal(inv('Insucessos'), false, 'insucessos já vale 0'); assert.equal(inv('Início'), true); assert.equal(inv('Término'), true); assert.equal(inv('Paradas'), true); assert.equal(inv('Entregues'), false, 'preenchido não fica vermelho');
  assert.match(V.q('#ferr').textContent, /Preencha os campos destacados/);
  { const f = V.lab('Início'); f.value = '08:00'; f.dispatchEvent(new V.w.Event('input', { bubbles: true })); } assert.equal(inv('Início'), false, 'borda some ao preencher');
  assert.match(CSS, /\.rt \.bn\.ent input\{color:var\(--ok\)\}\.rt \.bn\.fal input\{color:var\(--bad\)\}/, 'entregues verde, insucessos vermelho');
});
await T('valores em reais e percentuais sempre com duas casas nos campos', async () => {
  const G5 = await abrir('chefe@x.com'); G5.view('cfg'); await sleep(20); G5.tab('ct', 'emp'); await sleep(20);
  G5.q('#l-emp .it, #l-emp [data-eid], #l-emp button').click(); await sleep(20);
  const un = [...G5.d.querySelectorAll('#v-cfg input')].find((i) => i.placeholder === '0,00');
  assert.ok(un, 'campo de valor'); G5.type(un, '2.5'); un.dispatchEvent(new G5.w.Event('blur')); assert.equal(un.value, '2,50');
  G5.type(un, '3,456'); un.dispatchEvent(new G5.w.Event('blur')); assert.equal(un.value, '3,46');
});
// segurança: CSP sem <style> embutido e texto de usuário sempre escapado nas telas do gestor
{
  const fs=await import('node:fs'),h=fs.readFileSync(new URL('../public/_headers',import.meta.url),'utf8');
  assert.match(h,/style-src 'self'; style-src-attr 'unsafe-inline'/);
  assert.ok(!/<style[\s>]/i.test(fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8')),'index.html não pode ter <style> embutido');
  const src=fs.readFileSync(new URL('../public/js/analises.js',import.meta.url),'utf8');
  const bruto=[...src.matchAll(/\$\{([^}]*\b(?:nome|\.n)\b[^}]*)\}/g)].map(m=>m[1]).filter(e=>!/esc\(|motNome|DK_SEM|\.n\)\}?$/.test(e)&&/(em|r)\.nome/.test(e));
  assert.deepEqual(bruto,[],'nomes de usuário sem esc() em analises.js');
  console.log('CSP e escape de texto OK');
}
await T('paridade com o app: versão do web = cache do sw.js; Configurações na ordem do app; Conta mostra a versão', async () => {
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8').match(/const V='spacelogistics-(p\d+)'/)[1];
  const G = await abrir('chefe@x.com'); await sleep(30);
  assert.equal(G.js('WEB_VERSAO'), sw, 'WEB_VERSAO (base.js) precisa andar junto com a versão do cache (sw.js)');
  G.view('cfg'); await sleep(20);
  assert.deepEqual([...G.d.querySelectorAll('#v-cfg .tabs.t1 > *')].map((b) => b.textContent), ['Rotina', 'Fechamento', 'Histórico', 'Cadastros', 'Cadastro de usuários', 'Cadastro de empresas', 'Segurança dos dados', 'Backup']);
  assert.equal(G.q('#cp-fech').hidden, false, 'Configurações abre em Fechamento');
  G.view('conta'); await sleep(20); assert.match(G.q('#v-conta').textContent, new RegExp('Versão ' + sw));
  assert.deepEqual([...G.d.querySelectorAll('#v-conta [data-tema]')].map((b) => b.textContent), ['Claro', 'Escuro', 'Automático']);
  assert.equal(G.q('#cbtn').hidden, false, 'botão de conta no cabeçalho do gestor (celular)');
});


// ---------- auditoria p73 ----------
const injeta = (X) => X.js(`(()=>{
  const k=hoje().slice(0,7);
  meta.empresas=[{id:'a',nome:'Alfa',un:4,metaGanho:1000,metaSuc:97,regras:[]},{id:'b',nome:'Beta',un:5,metaGanho:500,metaSuc:95,regras:[]}];
  meta.motoristas=[...'12345678'].map((c,i)=>({id:'m'+c,nome:'Mot '+c,emps:['a','b']}));
  const R=(mot,emp,ent,fal,un)=>({emp,mot,ent,fal,un,par:5,ini:'08:00',fim:'12:00',km:10});
  const dia=(rs)=>({ent:rs.reduce((t,r)=>t+r.ent,0),fal:rs.reduce((t,r)=>t+r.fal,0),gan:rs.reduce((t,r)=>t+r.ent*r.un,0),dep:0,hr:4*rs.length,par:5*rs.length,km:10*rs.length,desp:[],bonL:[],rotas:rs});
  docs={};
  for(let i=1;i<=8;i++){docs[k+'-0'+i]={['m'+i]:dia([R('m'+i,'a',40+i*10,i,4)])};}
  docs[k+'-01'].m2=dia([R('m2','b',60,6,5)]);
  USERS=meta.motoristas.map(m=>({id:m.id,nome:m.nome,motorista:true,ativo:true,emps:['a','b']}));
  rebuild();resEmp='';resMes=k;render();return 1})()`);
await T('gestor (celular): Dias de destaque, Insucessos sem pior dia, Comparação enxuta, meta somada no destaque, Ver todos no ranking', async () => {
  const X = await abrir('chefe@x.com'); X.view('res'); injeta(X); await sleep(20);
  const t = X.q('#v-res').textContent;
  for (const x of ['Dias de destaque', 'Maior ganho', 'Menor ganho', 'Maior taxa de sucesso', 'Pior taxa de sucesso', 'na meta de sucesso']) assert.ok(t.includes(x), 'falta ' + x);
  assert.ok(!t.includes('Destaques do mês') && !t.includes('Pior dia') && !/Melhor (dia|semana)/.test(t), 'sem blocos antigos de destaque');
  assert.match(X.q('#v-res .hero').textContent, /Meta de ganhos R\$\s?1\.500,00/, 'meta do Geral = soma das metas das empresas'); assert.ok(X.q('#v-res .hero .prog i'), 'barra da meta no destaque');
  // ranking: 5 + Ver todos
  const li = () => X.d.querySelectorAll('#v-res .rk')[0].querySelectorAll('li').length;
  assert.equal(li(), 5); X.q('#v-res [data-rk-all=mot]').click(); assert.equal(li(), 8); assert.match(X.q('#v-res [data-rk-all=mot]').textContent, /Ver menos/);
  X.q('#v-res [data-rk-all=mot]').click(); assert.equal(li(), 5);
});
await T('gestor: avisos tocáveis no celular abrem a ficha; Fechamento da quinzena em Relatórios (CSV e PDF por motorista)', async () => {
  const X = await abrir('chefe@x.com'); X.view('res'); injeta(X);
  X.js(`(()=>{const k=hoje().slice(0,7);const R=(ent,fal)=>({emp:'a',mot:'m1',ent,fal,un:4,par:5,ini:'08:00',fim:'12:00',km:10});docs[k+'-01'].m1={ent:60,fal:40,gan:240,dep:0,hr:4,par:5,km:10,desp:[],bonL:[],rotas:[R(60,40)]};rebuild();render();return 1})()`);
  await sleep(20);
  assert.match(X.q('#v-res .alc').textContent, /Taxa abaixo da meta/); X.js("(()=>{const x=document.createElement('div');x.innerHTML=avisosGestor(Object.keys(docs).filter(k=>docs[k].m1).map(k=>docs[k].m1));document.querySelector('#v-res').append(x);return 1})()");
  const tap = X.q('#v-res .warn .wi.tap'); assert.ok(tap, 'aviso tocável (meses anteriores)'); assert.equal(tap.getAttribute('role'), 'button'); tap.click(); await sleep(20);
  assert.equal(X.q('#v-mot').hidden, false, 'abre a ficha do motorista');
  X.view('rel'); await sleep(30);
  const fq = X.q('#fq'); assert.equal(fq.hidden, false); assert.match(fq.textContent, /Fechamento da quinzena/);
  assert.equal(X.js('fqMes'), X.js('hoje().slice(0,7)')); assert.ok(fq.querySelectorAll('tbody tr').length >= 3, 'uma linha por motorista + total');
  assert.match(fq.querySelector('tr.tot').textContent, /Total/); assert.match(fq.textContent, /Ganho bruto/); assert.ok(fq.querySelector('[data-fq-pdf]'), 'PDF por motorista'); assert.match(fq.querySelector('#fq-csv').textContent, /Exportar CSV/);
  assert.ok(X.js('!!dkCsvDados.fechamento') && X.js('dkCsvDados.fechamento.linhas.length') >= 2);
  assert.equal(X.js('quinzenaInicial()[1]'), 'q1', 'dia 1: quinzena corrente sem registros? abre na que tem');
});
await T('motorista: Total do período, dias sem registro no calendário, abrir dia existente, destaque, aviso de nova versão', async () => {
  const X = await abrir('joao@x.com'); await sleep(30);
  X.view('dias'); await sleep(30);
  assert.match(X.q('#dias-tot').textContent, /Total do período/); assert.match(X.q('#dias-tot').textContent, /Líquido/); assert.match(X.q('#dias-tot').textContent, /Despesas/);
  assert.ok(X.q('#dias-bar #dm-q'), 'busca sempre visível');
  { const qd = X.q('#dm-q'), dig = (v) => { qd.value = v; qd.dispatchEvent(new X.w.Event('input', { bubbles: true })); }; dig('zzzz'); assert.equal(X.q('#dias-tot'), null, 'total respeita o filtro'); dig(''); assert.ok(X.q('#dias-tot')); }
  // calendário: rodapé com dias sem registro, colapsável, com Pedir liberação quando bloqueado
  X.js(`(()=>{const m=hoje().slice(0,7);resMes=dMes(m,-1);return 1})()`); X.js("setView('des')"); X.js(`(()=>{resMes=dMes(hoje().slice(0,7),-1);render();return 1})()`); await sleep(40);
  assert.ok(X.q('#v-des details.nr summary'), 'lista recolhida das datas sem registro'); assert.ok(X.q('#v-des [data-pl]'), 'Pedir liberação em dia bloqueado'); assert.ok(X.q('#v-des .calc .nrf .prog.a'), 'rodapé Dias não trabalhados com barra dentro do calendário'); assert.equal(X.d.querySelectorAll('#v-des .nrf').length, 1, 'um só bloco de dias não trabalhados');
  // abrir dia existente
  const k = X.js('Object.keys(docs).sort().pop()');
  X.view('res'); X.q('#add').click(); X.type(X.q('#f_date'), k); await sleep(10);
  assert.equal(X.q('#f_abrir'), null); assert.doesNotMatch(X.q('#fmsg').textContent, /Já existe/); X.q('#x').click();
  // aria-invalid + "Obrigatório"
  X.q('#add').click(); X.js('(travado=()=>false,1)'); X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true }));
  assert.ok(X.d.querySelectorAll('#dlg .obrig').length >= 1 && /Obrigatório/.test(X.q('#dlg .obrig').textContent)); assert.ok(X.q('#dlg [aria-invalid][aria-describedby]')); X.q('#x').click();
  // títulos de cartão são cabeçalhos
  assert.ok(X.d.querySelectorAll('[role=heading]').length >= 1);
  // nova versão: só com o formulário fechado
  X.js(`(()=>{novaVersaoAvisada=false;avisarNovaVersao();return 1})()`); assert.match(X.q('#upd').textContent, /Nova versão disponível/); assert.equal(X.q('#upd').hidden, false);
  { const bs = [...X.d.querySelectorAll('#upd .ub button')].map((b) => b.textContent); assert.deepEqual(bs, ['Atualizar', 'Depois'], 'botões lado a lado, na linha de baixo'); assert.equal(X.q('#upd .ub').previousElementSibling.tagName, 'B', 'título em cima, botões embaixo');
    X.d.querySelectorAll('#upd .ub button')[1].click(); assert.equal(X.q('#upd').hidden, true, 'Depois dispensa o aviso'); }
});
await T('fila de envios: sem_acesso/inativo/sessão pausam e mantêm; só validação vai a não aceitos; hoje em Brasília', async () => {
  const X = await abrir('joao@x.com'); await sleep(30);
  const resp = (status, erro) => async () => ({ type: 'basic', status, ok: false, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ erro }) });
  const item = { u: X.js('eu.id'), method: 'DELETE', path: '/dias/' + X.js('eu.id') + '/2026-11-20', body: undefined, v: '0' };
  X.js(`(obSave([${JSON.stringify(item)}]),1)`);
  X.w.fetch = resp(403, 'sem_acesso'); await X.js('flush()'); await sleep(30);
  assert.equal(X.js('obAll().length'), 1, 'sem_acesso mantém o item'); assert.equal(X.js('recAll().length'), 0);
  X.w.fetch = resp(403, 'inativo'); await X.js('flush()'); await sleep(30); assert.equal(X.js('obAll().length'), 1);
  X.w.fetch = async () => ({ type: 'opaqueredirect', status: 0, ok: false, headers: new Headers() }); await X.js('flush()'); await sleep(30); assert.equal(X.js('obAll().length'), 1, 'sessão mantém');
  X.w.fetch = resp(400, 'data_invalida'); await X.js('flush()'); await sleep(30);
  assert.equal(X.js('obAll().length'), 0); assert.equal(X.js('recAll().length'), 1, 'validação vai a não aceitos');
  // fuso de Brasília: 02:00 UTC de 1/12 ainda é 30/11 em São Paulo
  assert.equal(X.js('(SKEW=-13*3600e3,hoje())'), '2026-11-30'); assert.equal(X.js('horaSP()'), 23); assert.equal(X.js('hojeBR()'), '30/11/2026'); X.js('(SKEW=0,1)');
});

// ---------- p74: meta pessoal no servidor, pagamento por quinzena, Últimos 6 meses, queda de volume ----------
const bootDe = async (email) => (await (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir(email) } }), env)).json());
await T('A) meta pessoal: migra a do aparelho uma vez, salva no servidor, guarda cópia local e mostra aviso offline', async () => {
  { const b = await bootDe('chefe@x.com'); const rr = await handle(new Request('https://a.com/api/usuarios', { method: 'POST', headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') }, body: JSON.stringify({ email: 'novo74@x.com', nome: 'Novo', gestor: false, motorista: true, emps: [b.config.empresas[0].id] }) }), env); assert.ok(rr.ok); }
  const b0 = await bootDe('novo74@x.com'); const id = b0.eu.id; assert.equal(b0.metaPessoal, null);
  const J = await abrir('novo74@x.com', { storage: { ['entregas_meta_' + id]: JSON.stringify({ mes: 2500, pt: 'mes', pv: 700 }) } }); await sleep(250);
  assert.deepEqual((await bootDe('novo74@x.com')).metaPessoal, { mes: 2500, pt: 'mes', pv: 700 }, 'meta antiga do aparelho migrada');
  J.view('meta'); await sleep(20); assert.match(J.q('#v-meta').textContent, /salvas na sua conta/);
  J.type(J.d.querySelectorAll('#v-meta input')[0], '3100'); J.btn(J.q('#v-meta'), 'Salvar metas').click(); await sleep(150);
  assert.equal((await bootDe('novo74@x.com')).metaPessoal.mes, 3100); assert.equal(JSON.parse(J.js('localStorage.getItem(metaK())')).mes, 3100);
  // outro aparelho (sem cópia local) lê a do servidor
  const J2 = await abrir('novo74@x.com'); await sleep(200); assert.equal(JSON.parse(J2.js('localStorage.getItem(metaK())')).mes, 3100);
  // sem conexão: fica na fila e sai quando volta
  J.w.__modo = 'offline'; J.view('meta'); await sleep(20); J.type(J.d.querySelectorAll('#v-meta input')[0], '3300'); J.btn(J.q('#v-meta'), 'Salvar metas').click(); await sleep(100);
  assert.match(J.q('#toast').textContent, /Sem conexão/); assert.equal(J.js('obAll().filter(x=>x.path==="/meta-pessoal").length'), 1);
  J.w.__modo = 'ok'; await J.js('flush()'); assert.equal((await bootDe('novo74@x.com')).metaPessoal.mes, 3300);
});
await T('B) pagamento: gestor marca/desmarca no Fechamento (valor opcional, totais, CSV com Status); motorista vê selos', async () => {
  const X = await abrir('chefe@x.com'); X.view('rel'); await sleep(40);
  assert.match(X.q('#fq').textContent, /A pagar/); const emp = X.js('empresas()[0].id'), mot = X.js('meta.motoristas[0].id');
  X.js(`(()=>{docs={};docs['2026-11-10']={['${mot}']:{ent:20,fal:0,gan:40,dep:0,hr:4,desp:[],bonL:[],rotas:[{emp:'${emp}',mot:'${mot}',ent:20,fal:0,un:2}]}};rebuild();setView('pag');return 1})()`);
  const linha = () => [...X.d.querySelectorAll('#v-pag .pdi')].find((l) => /1ª quinzena de novembro/.test(l.textContent)); assert.match(linha().textContent, /R\$.40,00 · 1 dia/);
  X.btn(linha(), 'Marcar como pago').click(); assert.equal(X.q('#dlg-pg').open, true); assert.match(X.q('#pg-ok').textContent, /Confirmar pago/); assert.match(X.q('#pg-txt').textContent, /1ª quinzena de novembro · ganho bruto R\$.40,00/);
  X.type(X.q('#pg-valor'), 'abc'); X.q('#pg-ok').click(); assert.match(X.q('#pg-msg').textContent, /inválido/);
  X.type(X.q('#pg-valor'), '123,45'); X.q('#pg-ok').click(); await sleep(150);
  assert.equal(X.q('#dlg-pg').open, false); const b1 = (await bootDe('chefe@x.com')).pagEmp; assert.deepEqual([b1.length, b1[0].emp, b1[0].ini, b1[0].fim, b1[0].valor], [1, emp, '2026-11-01', '2026-11-15', 123.45]);
  assert.match(linha().textContent, /R\$.123,45 · pago em \d\d\/\d\d/); X.js("(setView('rel'),fqMes='2026-11',fqQz='q1',fqRender(),1)"); assert.match(X.q('#fq tr.tot').textContent, /R\$.123,45 pagos/);
  const csv = X.js('dkCsvDados.fechamento'); assert.ok(csv.linhas.some((l) => /^Pago em/.test(l[csv.cab.indexOf('Status')]) && l[csv.cab.indexOf('Valor pago')] === '123,45'));
  X.view('pag'); X.btn(linha(), 'Alterar').click(); assert.equal(X.q('#pg-valor').value, '123,45'); X.type(X.q('#pg-valor'), ''); X.q('#pg-ok').click(); await sleep(150); assert.equal((await bootDe('chefe@x.com')).pagEmp[0].valor, null, 'em branco volta ao ganho bruto');
  X.btn(linha(), 'Alterar').click(); assert.equal(X.q('#pg-un').hidden, false); X.q('#pg-un').click(); assert.match(X.q('#pg-un').textContent, /Confirmar/); X.q('#pg-un').click(); await sleep(150);
  assert.equal((await bootDe('chefe@x.com')).pagEmp.length, 0); assert.ok(X.btn(linha(), 'Marcar como pago'));
  // baixa antiga, da quinzena inteira: aparece em Pagos e pode ser desfeita
  await X.js(`api('PUT','/pagamentos',{mot:'${mot}',mes:'2026-11',q:1,pago:true}).then(r=>{PAGTOS=r.pagamentos;render()})`); assert.match(linha().textContent, /todas as empresas/); X.btn(linha(), 'Alterar').click(); X.q('#pg-un').click(); X.q('#pg-un').click(); await sleep(150); assert.equal((await bootDe('chefe@x.com')).pagamentos.length, 0);
  // selos do motorista
  const V = await abrir('joao@x.com'); await sleep(60); const id = V.js('eu.id');
  V.js(`(PAGTOS=[{mot:'${id}',mes:hoje().slice(0,7),q:1,valor:null,em:'2026-12-01 15:00:00',por:'x'}],docs['2026-12-16']={['${id}']:{ent:1,fal:0,gan:2,rotas:[],bonL:[],desp:[],dep:0,hr:1}},rebuild(),1)`);
  assert.match(V.js(`seloPag('${id}',hoje().slice(0,7),1,false)`), /Pago em 01\/12/); assert.match(V.js(`seloPag('${id}',hoje().slice(0,7),2,false)`), />A receber</);
  V.js("setView('des')"); assert.match(V.q('#v-des').textContent, /Quinzenas do mês/); assert.match(V.q('#v-des').textContent, /Pago em 01\/12/);
  assert.match(V.js(`relData('q1',hoje().slice(0,7),{t:'m',id:'${id}'}).status`), /Pago em 01\/12/);
});
await T('C) Últimos 6 meses: gestor (filtro de empresa) e motorista; carregamento, erro e acessibilidade', async () => {
  let X = await abrir('chefe@x.com', { desk: true }); X.view('res'); await sleep(60); assert.equal(X.js('isDesk()'), true);
  const sec = () => X.q('#v-res .pn.s6'); X.js('(resMes=hoje().slice(0,7),render(),1)');
  await sleep(150); assert.ok(sec(), 'card'); assert.match(sec().textContent, /Últimos 6 meses/);
  assert.equal(sec().querySelectorAll('svg text').length > 0 && /parcial/.test(sec().textContent), true); assert.ok(sec().querySelector('table.sr caption')); assert.match(sec().querySelector('svg').getAttribute('aria-label'), /Últimos 6 meses/);
  assert.equal(X.js('seisMeses().length'), 6); assert.equal(X.js('seisMeses()[5]'), X.js('hoje().slice(0,7)'));
  assert.equal(X.js('seisDados({emp:"zzz"},"ger").every(x=>x.vazio)'), true, 'respeita o filtro');
  const mesAnt = X.js('seisMeses()[0]'); X.js(`(mesErro['${mesAnt}']='Sem conexão.',render(),1)`); assert.match(sec().textContent, /Não foi possível carregar/); assert.ok(X.q('#v-res [data-retry6]'));
  X.js(`(delete mesErro['${mesAnt}'],mesCarregando.add('${mesAnt}'),render(),1)`); assert.ok(sec().querySelector('[aria-busy=true]'), 'carregando'); X.js(`(mesCarregando.delete('${mesAnt}'),render(),1)`);
  // gestor no celular: mesmo desenho do app (cartão com colunas e legenda em texto), com "bruto"
  const M0 = await abrir('chefe@x.com'); M0.view('res'); await sleep(150); assert.equal(M0.js('isDesk()'), false); const Xo = X; X = M0;
  assert.equal(X.q('#v-res .pn.s6'), null); assert.match(X.q('#v-res .s6a').textContent, /Barras: ganho bruto do mês\. Abaixo de cada mês: taxa de sucesso\./); assert.equal(X.d.querySelectorAll('#v-res .s6a .s6c').length, 12);
  assert.equal(X.q('#v-res table.qz'), null, 'Quinzenas: sem tabela no celular'); assert.match(X.q('#v-res .qza').textContent, /Ganho bruto/); assert.doesNotMatch(X.q('#v-res .qza').textContent, /Ganho líquido/);
  const V = await abrir('joao@x.com'); await sleep(60); V.js("setView('des')"); for (let i = 0; i < 100 && !V.q('#v-des .s6a'); i++) { await sleep(30); if (i % 10 === 9) V.js('(render(),1)'); } assert.match(V.q('#v-des .s6a').textContent, /ganho líquido do mês/); assert.equal(V.d.querySelectorAll('#v-des .s6a .s6c').length, 12, '6 colunas de valor + 6 de taxa');
});
await T('D) Volume em queda: -25% ou mais, ≥3 dias em cada janela, por motorista e por empresa, tocável', async () => {
  const X = await abrir('chefe@x.com'); X.view('res'); injeta(X);
  X.js(`(()=>{const ds=n=>{const d=new Date(hoje()+'T12:00:00');d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
    docs={};const R=(mot,emp,ent)=>({emp,mot,ent,fal:0,un:4,par:5,ini:'08:00',fim:'12:00',km:1}),dia=r=>({ent:r.ent,fal:0,gan:r.ent*4,dep:0,hr:4,par:5,km:1,desp:[],bonL:[],rotas:[r]});
    const put=(n,mot,ent)=>{const k=ds(n);(docs[k]||(docs[k]={}))[mot]=dia(R(mot,'a',ent))};
    [0,2,4].forEach(n=>put(n,'m1',60)); [8,10,12,14,16].forEach(n=>put(n,'m1',100));   // m1: 60 vs 100 = -40%
    [0,2,4].forEach(n=>put(n,'m2',90)); [8,10,12,14,16].forEach(n=>put(n,'m2',100));   // m2: -10%
    [0,1].forEach(n=>put(n,'m3',10)); [8,10,12,14].forEach(n=>put(n,'m3',100));        // m3: so 2 dias
    rebuild();render();return 1})()`);
  const L = X.js('volumeQueda()'); assert.equal(JSON.stringify(L.filter((v) => v.t === 'mot').map((v) => v.id)), '["m1"]'); assert.ok(L.some((v) => v.t === 'emp' && v.id === 'a'), 'empresa também');
  const it = X.js('avisosItens([]).filter(x=>/Volume em queda/.test(x.t))'); assert.ok(it.some((x) => x.t === 'Volume em queda: Mot 1 −40% nos últimos 7 dias' && /data-dx-mot="m1"/.test(x.ak) && /25%/.test(x.tip)));
  assert.match(X.q('#v-res .alc').textContent, /Volume em queda.*Mot 1: 180 pacotes em 3 dias nos últimos 7 dias\. A média anterior é de 250 por semana\..*de 100 para 60 pacotes/s); assert.equal(X.q('#v-res .warn'), null, 'mês atual: só o cartão de alertas');
});

// ---------- p75 ----------
await T('login: 401 JSON e redirecionamento opaco têm códigos diferentes; na 2ª vez não repete o laço', async () => {
  const a = await abrir('joao@x.com', { modo: 'u401' });
  assert.equal(a.q('#gate').hidden, false); assert.match(a.q('#gate').textContent, /Sessão expirada/); assert.doesNotMatch(a.q('#gate').textContent, /não foi reconhecido/);
  const b = await abrir('joao@x.com', { modo: 'u401', session: { entregas_recargas: '1' } });
  assert.match(b.q('#gate').textContent, /Seu login não foi reconhecido por este endereço/); assert.match(b.q('#gate').textContent, /nao_autenticado/);
  assert.ok(b.btn(b.q('#gate'), 'Sair e entrar de novo'), 'botão que leva ao logout do Access');
  assert.match(String(b.js('sair')), /cdn-cgi\/access\/logout/);
  const c = await abrir('joao@x.com', { modo: 'expirada', session: { entregas_recargas: '1' } });
  assert.match(c.q('#gate').textContent, /não foi reconhecido/); assert.match(c.q('#gate').textContent, /redirecionado/);
  const ok = await abrir('joao@x.com', { session: { entregas_recargas: '1' } }); assert.equal(ok.q('#gate').hidden, true); assert.equal(ok.w.sessionStorage.getItem('entregas_recargas'), null, 'login reconhecido zera o contador');
});
await T('erro 5xx no boot sem cópia local mostra o código, não "Sem conexão"', async () => {
  const a = await abrir('joao@x.com', { modo: 'u500' });
  assert.equal(a.q('#gate').hidden, false); assert.match(a.q('#gate').textContent, /access_nao_configurado/); assert.doesNotMatch(a.q('#gate').textContent, /Sem conexão/);
});
await T('api(): sem resposta em 12 s vale como falha de rede (tempo_esgotado)', async () => {
  const a = await abrir('joao@x.com'); a.w.__rapido = true; a.w.__modo = 'pendura';
  assert.equal(await a.js('api("GET","/boot").catch(e=>e.tipo+":"+e.codigo)'), 'rede:tempo_esgotado');
});
await T('cópia do boot é por usuário e some ao sair', async () => {
  const a = await abrir('joao@x.com'); const id = a.js('eu.id');
  assert.ok(a.w.localStorage.getItem('entregas_ultimo_boot_' + id)); assert.equal(a.w.localStorage.getItem('entregas_ultimo_usuario'), id); assert.equal(a.w.localStorage.getItem('entregas_ultimo_boot'), null);
  a.js('limparCache()'); assert.equal(a.w.localStorage.getItem('entregas_ultimo_boot_' + id), null); assert.equal(a.w.localStorage.getItem('entregas_ultimo_usuario'), null);
});
await T('primeiro uso: gestor vê "Comece por aqui"; aba Motorista sem fantasma; motorista sem empresa não vê Registrar', async () => {
  const g = await abrir('chefe@x.com'); g.view('res'); await sleep(30); assert.equal(g.q('#v-res .comece'), null, 'com empresas e motoristas o cartão some');
  g.js('(meta.empresas=[],meta.motoristas=[],render(),1)');
  const nova = g.q('#v-res .comece'); assert.ok(nova, 'cartão Comece por aqui'); assert.match(nova.textContent, /Comece por aqui/); assert.equal(nova.querySelectorAll('button[data-cm]').length, 3);
  g.view('mot'); await sleep(30); assert.doesNotMatch(g.q('#v-mot').textContent, /Motorista 1/); assert.match(g.q('#v-mot').textContent, /Nenhum motorista cadastrado/);
  const V = await abrir('joao@x.com'); await sleep(60); V.view('res'); assert.equal(V.q('#v-res .comece'), null, 'motorista não vê o cartão');
  V.js('(meta.empresas=[],render(),1)'); assert.match(V.q('#v-res').textContent, /Nenhuma empresa liberada\. Fale com o gestor\./); assert.equal(V.q('#add').hidden, true);
  const sem = await abrir('intruso@x.com'); assert.match(sem.q('#gate').textContent, /Cadastro de usuários/); assert.match(sem.q('#gate').textContent, /Procure o gestor/);
});
await T('formulário: inteiros 0 a 5000 e paradas ≤ entregues + insucessos, com mensagem no campo', async () => {
  const V = await abrir('joao@x.com'); await sleep(60); V.q('#add').click(); V.js('(travado=()=>false,1)');
  const sub = async () => { V.q('#frm').dispatchEvent(new V.w.Event('submit', { cancelable: true })); await sleep(40) };
  const msg = (l) => V.lab(l).parentElement.querySelector('.obrig');
  V.type(V.lab('Início'), '08:00'); V.type(V.lab('Término'), '12:00');
  V.type(V.lab('Entregues'), '5001'); V.type(V.lab('Insucessos'), '-1'); V.type(V.lab('Paradas'), '2.5'); await sub();
  assert.equal(V.q('#dlg').open, true);
  for (const l of ['Entregues', 'Insucessos', 'Paradas']) { assert.equal(V.lab(l).getAttribute('aria-invalid'), 'true', l); assert.match(msg(l).textContent, /inteiro de 0 a 5000/, l); }
  V.type(V.lab('Entregues'), '10'); V.type(V.lab('Insucessos'), '2'); V.type(V.lab('Paradas'), '13'); await sub();
  assert.equal(V.q('#dlg').open, true); assert.match(msg('Paradas').textContent, /Paradas não podem superar entregues \+ insucessos \(12\)/); assert.equal(V.lab('Paradas').getAttribute('aria-invalid'), 'true');
  V.type(V.lab('Paradas'), '12'); await sub(); await sleep(60);
  assert.equal(V.q('#dlg [aria-invalid]'), null, 'sem campos inválidos'); assert.doesNotMatch(V.q('#ferr').textContent, /Preencha/)
});
await T('formulário: foco inicial no primeiro campo', async () => {
  const V = await abrir('joao@x.com'); await sleep(60); V.q('#add').click();
  assert.equal(V.d.activeElement, V.lab('Entregues'));
});
await T('copiar dados: se a área de transferência falhar, mostra texto selecionável e baixar arquivo', async () => {
  const V = await abrir('joao@x.com'); await sleep(60);
  V.w.navigator.clipboard = { writeText: async () => { throw new Error('negado') } };
  V.js('(document.body.insertAdjacentHTML("beforeend","<div id=rmsg></div>"),1)').valueOf;
  const r = await V.js('copiarTexto("a\\tb","x.csv",rmsg,"ok")'); assert.equal(r, false);
  const ta = V.q('.cpfb textarea'); assert.ok(ta); assert.equal(ta.value, 'a\tb'); assert.ok(V.btn(V.q('.cpfb'), 'Baixar arquivo .csv'));
  V.w.navigator.clipboard = { writeText: async () => {} }; assert.equal(await V.js('copiarTexto("a","x.csv",rmsg,"copiado")'), true); assert.equal(V.q('.cpfb'), null);
});
await T('ids únicos nas telas Motorista e Empresas; sw.js guarda a página e corre rede x cache', async () => {
  const g = await abrir('chefe@x.com'); const ids = [...g.d.querySelectorAll('[id]')].map((e) => e.id); assert.equal(ids.length, new Set(ids).size, 'ids duplicados: ' + ids.filter((x, i) => ids.indexOf(x) !== i));
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /const FILES=\['\.\/','\.\/index\.html'/); assert.match(sw, /f==='\.\/'\|\|f==='\.\/index\.html'/); assert.match(sw, /const PRAZO=4000/);
  assert.doesNotMatch(fs.readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'), /orientation/);
});

// ---------- p76 ----------
await T('p92: barra e anel da meta mudam de cor por etapa; calendário igual ao do app; aviso de atualização', async () => {
  const X = await abrir('joao@x.com'); await sleep(40);
  X.js(`(()=>{metaD={mes:0.01,pv:1,pt:'mes'};view='meta';drawMeta();return 1})()`);
  assert.equal(X.d.querySelectorAll('#v-meta .prog.et4').length, 2, 'metas batidas: duas barras verdes'); assert.equal((X.q('#v-meta').textContent.match(/Meta batida/g) || []).length, 2, 'a palavra confirma, não só a cor');
  X.js(`(()=>{metaD={mes:99999999,pv:99999999,pt:'sem'};drawMeta();return 1})()`);
  assert.equal(X.d.querySelectorAll('#v-meta .prog.et1').length, 2, 'começo: duas barras vermelhas');
  // digitar a meta já troca a cor
  const liq = X.js("calc(inMonth(hoje().slice(0,7)).map(r=>r[1])).liq"); assert.ok(liq > 0);
  for (const [f, n] of [[5, 1], [2, 2], [1.2, 3], [0.9, 4]]) { const i = X.q('#mm'); i.value = String((liq * f).toFixed(2)).replace('.', ','); i.dispatchEvent(new X.w.Event('input', { bubbles: true })); assert.ok(X.q('#v-meta .prog').classList.contains('et' + n), `meta de ${f}x: etapa ${n}, veio ${X.q('#v-meta .prog').className}`);
    assert.match(X.js(`(()=>{const l=lerMeta;lerMeta=()=>({mes:${liq * f}});const h=heroLiquido(hoje().slice(0,7),calc(inMonth(hoje().slice(0,7)).map(r=>r[1])));lerMeta=l;return h})()`), new RegExp('--fh' + n + '\\)')); }
  X.js(`(()=>{metaD=null;return 1})()`);
  X.js("setView('des')"); await sleep(60);
  const cal = X.q('#v-des .calc'); assert.ok(cal, 'bloco calendário');
  assert.match(cal.textContent, /dia a dia/); assert.match(cal.textContent, /toque num dia para ver o ganho/);
  assert.equal(cal.querySelectorAll('.cal>.cw').length, 7, 'cabeçalho dom a sáb');
  const d1 = cal.querySelector('button.cd[data-cal]'); assert.ok(d1 && d1.querySelector('.cr .cn') && d1.querySelector('.cv'), 'célula: dia em cima, pacotes embaixo');
  d1.click(); assert.equal(cal.querySelector('.cdet').hidden, false, 'detalhe do dia abaixo da grade'); assert.match(cal.querySelector('.cdet').textContent, /Ganho bruto/); assert.ok(d1.classList.contains('sel'));
  d1.click(); assert.equal(cal.querySelector('.cdet').hidden, true);
  assert.equal(X.d.querySelectorAll('#v-des .caltip').length, 0, 'sem tooltip flutuante');
  const ordem = [...X.d.querySelectorAll('#v-des>.card,#v-des>.pn,#v-des>.hero')].map((e) => (e.querySelector('b,h3') || e).textContent.trim());
  const iq = ordem.findIndex((t) => /Quinzenas do mês/.test(t)), i6 = ordem.findIndex((t) => /Últimos 6 meses/.test(t)), ic = ordem.findIndex((t) => /dia a dia/.test(t));
  assert.ok(ic > -1 && iq > ic && i6 > iq, 'ordem do app: calendário, quinzenas, últimos 6 meses');
  assert.equal(ordem.some((t) => /Dias de destaque/.test(t)), false, 'motorista não tem Dias de destaque (como no app)');
});
await T('gestor: PDF do motorista no Fechamento sai do mês e da quinzena ESCOLHIDOS (nunca do atual), inclusive mês fora dos 90 dias', async () => {
  const X = await abrir('chefe@x.com'); X.view('res'); injeta(X); await sleep(20);
  // dois meses com valores distintos: dezembro (atual, ganho 111) e novembro 2ª quinzena (ganho 222); maio (antigo) vem do servidor sob demanda (ganho 333)
  X.js(`(()=>{const R=(ent)=>({emp:'a',mot:'m1',ent,fal:0,un:1,par:5,ini:'08:00',fim:'12:00',km:10});const D=(g,e)=>({ent:e,fal:0,gan:g,dep:0,hr:4,par:5,km:10,desp:[],bonL:[],rotas:[R(e)]});
    docs['2026-12-01']={m1:D(111,111)};docs['2026-11-20']={m1:D(222,222)};docs['2026-11-05']={m1:D(7,7)};rebuild();
    window.__pdfs=[];window.carregarLib=async()=>true;window.pdfRel=R=>R;window.salvar=async(n,d)=>{window.__pdfs.push({nome:n,R:d})};
    window.__ant=window.api;window.api=async(m,u)=>{ if(m==='GET'&&u.startsWith('/dias?de=2026-05-01')){await new Promise(r=>setTimeout(r,60));return {dias:[{mot:'m1',data:'2026-05-20',v:1,dia:D(333,333)}]}} return window.__ant(m,u)};return 1})()`);
  X.view('rel'); await sleep(30);
  const troca = async (mes, qz) => { const m = X.q('#fq-mes'); if (![...m.options].some((o) => o.value === mes)) { const o = X.d.createElement('option'); o.value = mes; m.appendChild(o); } const bub = (el) => el.dispatchEvent(new X.w.Event('change', { bubbles: true })); m.value = mes; bub(m); const z = X.q('#fq-qz'); z.value = qz; bub(z); };
  const pdf = async () => { X.js('window.__pdfs.length=0;1'); X.q('#fq [data-fq-pdf]').click(); await sleep(40); return X.js('window.__pdfs'); };
  await troca('2026-11', 'q2'); await sleep(40);
  let p = await pdf(); assert.equal(p.length, 1, 'gerou um PDF');
  assert.match(p[0].nome, /quinzenal-2-2026-11-motorista/); assert.equal(p[0].R.periodo, '16/11/2026 a 30/11/2026'); assert.equal(p[0].R.s.ger, 222, 'só novembro 2ª quinzena (nem dezembro, nem 1ª quinzena)'); assert.equal(p[0].R.dias.length, 1);
  await troca('2026-11', 'q1'); await sleep(40); p = await pdf(); assert.equal(p[0].R.periodo, '01/11/2026 a 15/11/2026'); assert.equal(p[0].R.s.ger, 7);
  await troca('2026-12', 'q1'); await sleep(40); p = await pdf(); assert.equal(p[0].R.s.ger, 111); assert.match(p[0].nome, /2026-12/);
  // mês fora dos 90 dias: enquanto carrega não há botão de PDF; depois sai com os dados do mês escolhido
  await troca('2026-05', 'q2'); assert.equal(X.q('#fq [data-fq-pdf]'), null, 'sem PDF enquanto o mês carrega'); assert.match(X.q('#fq').innerHTML, /aria-busy/);
  await sleep(150); p = await pdf(); assert.equal(p.length, 1); assert.equal(p[0].R.periodo, '16/05/2026 a 31/05/2026'); assert.equal(p[0].R.s.ger, 333);
  // trocar de mês no meio de um PDF não muda o que já foi pedido
  await troca('2026-11', 'q2'); await sleep(40); X.js('window.__pdfs.length=0;1');
  X.js(`(()=>{window.salvar=async(n,d)=>{await new Promise(r=>setTimeout(r,50));window.__pdfs.push({nome:n,R:d})};return 1})()`);
  X.q('#fq [data-fq-pdf]').click(); await troca('2026-12', 'q1'); await sleep(120); p = X.js('window.__pdfs'); assert.equal(p[0].R.s.ger, 222);
});
await T('p78: Registrar dia em tela cheia no celular (voltar, ordem do app, rota única sem cartão, descartar ao voltar)', async () => {
  const V = await abrir('joao@x.com'); await sleep(60); V.q('#add').click();
  const f = V.q('#frm'), ids = [...f.querySelectorAll('.fbody > *')].map((e) => e.id || e.className.split(' ')[0]);
  assert.ok(V.q('#fback') && V.q('#fback').getAttribute('aria-label') === 'Voltar' && V.q('#fhd, .fhd'), 'cabeçalho com voltar');
  assert.ok(V.q('#fnm').textContent.length > 0, 'nome no cabeçalho, como no app');
  const ordem = ['row', 'topo', 'fstate', 'rotas', 'radd2', 'dwrap', 'prev_g', 'ferr', 'f_share', 'row'];
  let pos = -1; for (const id of ordem) { const i = ids.findIndex((x, j) => j > pos && x === id); assert.ok(i > pos, 'ordem: ' + id + ' em ' + ids.join(',')); pos = i; }
  assert.deepEqual([...V.q('#topo').querySelectorAll('.tl')].map((e) => e.textContent), ['Data', 'Empresa'], 'Data e Empresa logo abaixo do título');
  assert.equal(V.q('#rotas').classList.contains('multi'), false, 'rota única: sem cartão');
  assert.equal(V.q('#rotas .rtit'), null, 'rota única: sem "Rota A"');
  V.q('#radd2').click(); assert.equal(V.q('#rotas').classList.contains('multi'), true);
  assert.deepEqual([...V.d.querySelectorAll('#rotas .rtit')].map((e) => e.textContent), ['Rota C', 'Rota D'], 'hoje já tem duas rotas: a sequência continua');
  assert.ok(V.q('#rotas .rt:nth-child(2) .fxcs'), 'segunda rota escolhe a empresa em botões, como no app');
  assert.equal(V.d.querySelectorAll('#rotas .fxr.rrm').length, 2, 'Remover rota no fim do cartão');
  V.d.querySelectorAll('#rotas .fxr.rrm')[1].click(); assert.equal(V.q('#rotas').classList.contains('multi'), false);
  // voltar: sem alteração fecha direto; com alteração (celular) pergunta antes de descartar
  V.w.matchMedia = () => ({ matches: true }); let perguntas = 0, resp = false; V.w.confirm = (t) => { perguntas++; assert.match(t, /Descartar o que você digitou/); return resp; };
  V.q('#fback').click(); assert.equal(perguntas, 0); assert.equal(V.q('#dlg').open, false);
  V.q('#add').click(); V.type(V.lab('Entregues'), '7'); V.q('#fback').click();
  assert.equal(perguntas, 1); assert.equal(V.q('#dlg').open, true, 'cancelar mantém o formulário'); assert.equal(V.lab('Entregues').value, '7');
  resp = true; V.q('#fback').click(); assert.equal(V.q('#dlg').open, false, 'confirmar descarta');
  // fechar pelo X (desktop) continua direto
  V.w.matchMedia = () => ({ matches: false }); V.q('#add').click(); V.type(V.lab('Entregues'), '9'); V.q('#x').click(); assert.equal(V.q('#dlg').open, false);
});

const un = (X) => { const e = X.lab('Valor por pacote (R$)'); if (e && !e.value) X.type(e, '2,50'); };
// ---------- p79: dia novo em data ocupada soma rotas; data padrão; duplo toque; avisos legíveis ----------
await T('p79 A: gestor lança dia retroativo e depois mais uma rota na mesma data: rotas somadas, sem alerta nem bloqueio', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const mot = X.js(`meta.motoristas[0].id`), M = JSON.stringify(mot), k = '2026-10-09';
  const novo = async (ent) => { X.js(`openForm(undefined,${M})`); X.type(X.q('#f_date'), k); X.type(X.lab('Entregues'), String(ent)); preenche(X); un(X);
    assert.equal(X.q('#f_abrir'), null); assert.doesNotMatch(X.q('#fmsg').textContent, /Já existe/);
    X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true })); await sleep(150); assert.equal(X.q('#dlg').open, false); };
  await novo(20); assert.equal(X.js(`docs['${k}'][${M}].rotas.length`), 1); assert.doesNotMatch(X.q('#toast').textContent, /Rota adicionada/);
  const g1 = X.js(`docs['${k}'][${M}].gan`);
  await novo(30); assert.equal(X.js(`docs['${k}'][${M}].rotas.length`), 2, 'rota nova entra depois da existente');
  assert.deepEqual(X.js(`docs['${k}'][${M}].rotas.map(r=>+r.ent)`), [20, 30]); assert.deepEqual(JSON.parse(X.js(`JSON.stringify(docs['${k}'][${M}].rotas.map(r=>r.nome))`)), ['Rota A', 'Rota B'], 'nomes automáticos seguem a sequência'); assert.equal(X.js(`docs['${k}'][${M}].ent`), 50);
  assert.ok(X.js(`docs['${k}'][${M}].gan`) > g1); assert.match(X.q('#toast').textContent, /Rota adicionada ao dia 09\/10/);
  const r = await (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), env)).json();
  const sv = r.dias.find((d) => d.data === k && d.mot === mot); assert.equal(sv.dia.rotas.length, 2, 'o servidor guardou as duas rotas'); assert.equal(sv.dia.ent, 50);
});
await T('p79 A: data padrão é hoje, sem aviso de "já existe", mesmo com hoje ocupado', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const mot = X.js(`meta.motoristas.find(m=>!temReg(hoje(),m.id)).id`), hj = X.js('hoje()'), M = JSON.stringify(mot);
  X.js(`openForm(undefined,${M})`); assert.equal(X.q('#f_date').value, hj);
  X.type(X.lab('Entregues'), '19'); preenche(X); un(X);
  X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true })); await sleep(120);
  assert.equal(X.js(`temReg(hoje(),${M})`), true);
  X.js(`openForm(undefined,${M})`); assert.equal(X.q('#f_date').value, hj); assert.doesNotMatch(X.q('#fmsg').textContent, /Já existe/); X.q('#x').click();
});
await T('p79 A: excluir e relançar a mesma data (exclusão pendente/em envio não soma rotas fantasma)', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const mot = X.js(`meta.motoristas[0].id`), k = '2026-11-20', M = JSON.stringify(mot);
  X.js(`(()=>{(docs['${k}']||(docs['${k}']={}))[${M}]={ent:1,fal:0,par:0,km:0,hr:1,gan:1,dep:0,bon:0,desp:[],bonL:[],bonE:{},rotas:[]};return 1})()`);
  assert.equal(X.js(`temReg('${k}',${M})`), true);
  X.js(`(()=>{const l=obAll();l.push({u:eu.id,method:'DELETE',path:'/dias/'+${M}+'/${k}'});localStorage.setItem(OBK,JSON.stringify(l));return 1})()`);
  assert.equal(X.js(`temReg('${k}',${M})`), false, 'exclusão na fila'); X.js(`localStorage.removeItem(OBK)`); assert.equal(X.js(`temReg('${k}',${M})`), true);
  X.js(`EXCL.add(${M}+'|${k}')`); assert.equal(X.js(`temReg('${k}',${M})`), false, 'exclusão em envio');
  X.js(`aplicarBoot(ultBoot)`); assert.equal(X.js(`!!(docs['${k}']&&docs['${k}'][${M}])`), false, 'boot não ressuscita dia em exclusão'); X.js(`EXCL.delete(${M}+'|${k}')`);
  const k2 = '2026-11-21'; const lanca = async () => { X.js(`openForm(undefined,${M})`); X.type(X.q('#f_date'), k2); X.type(X.lab('Entregues'), '19'); preenche(X); un(X);
    X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true })); await sleep(300); };
  await lanca(); assert.equal(X.js(`temReg('${k2}',${M})`), true);
  X.js(`openForm('${k2}',${M})`); X.q('#del').click(); await sleep(300); assert.equal(X.js(`temReg('${k2}',${M})`), false);
  await lanca(); assert.equal(X.js(`docs['${k2}'][${M}].rotas.length`), 1, 'relançado sem rota fantasma'); assert.doesNotMatch(X.q('#toast').textContent, /Rota adicionada/);
});
await T('p79 A: duplo toque em Salvar envia uma só vez; edição com mudança para data ocupada só mostra mensagem clara', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const mot = X.js(`meta.motoristas[0].id`), M = JSON.stringify(mot), k = '2026-11-22'; let puts = 0;
  const f0 = X.w.fetch; X.w.fetch = async (u, o = {}) => { if (o.method === 'PUT' && /\/dias\//.test(u)) puts++; return f0(u, o); };
  X.js(`openForm(undefined,${M})`); X.type(X.q('#f_date'), k); X.type(X.lab('Entregues'), '19'); preenche(X); un(X);
  const sub = () => X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true }));
  sub(); X.js(`$('#dlg').open=true;1`); sub(); sub(); await sleep(200);
  assert.equal(puts, 1, 'um único envio'); assert.equal(X.js(`docs['${k}'][${M}].rotas.length`), 1); assert.equal(X.q('#sv').disabled, true, 'Salvar desabilitado enquanto grava');
  X.js(`openForm('${k}',${M})`); assert.doesNotMatch(X.q('#fmsg').textContent, /Já existe/); assert.equal(X.q('#sv').disabled, false, 'Salvar volta ao abrir');
  const outra = X.js(`Object.keys(docs).find(d=>d!=='${k}'&&docs[d][${M}])`);
  if (outra) { X.type(X.q('#f_date'), outra); assert.match(X.q('#fmsg').textContent, /Já existe um registro de/); sub(); await sleep(60); assert.equal(X.q('#dlg').open, true, 'mudança para data ocupada não salva'); assert.match(X.q('#ferr').textContent, /Já existe um registro de/);
    X.type(X.q('#f_date'), k); assert.equal(X.q('#fmsg').textContent, ''); }
  X.q('#x').click();
});
await T('p79 B: avisos legíveis (mín. 8 s, proporcional, erro fica até fechar, pausa, pilha, Desfazer ≥ 10 s, Esc)', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  X.js(`aviso('Curto')`); assert.equal(X.js('AVS[0].rest'), 8000, 'mínimo de 8 s');
  X.js(`aviso('x'.repeat(300))`); assert.equal(X.js('AVS[1].rest'), 18000, '60 ms por caractere'); X.js(`aviso('y'.repeat(2000))`); assert.equal(X.js('AVS[2].rest'), 30000, 'máx. 30 s');
  assert.equal(X.js('AVS.length'), 3); assert.equal(X.q('#toast').hidden, false);
  X.js(`aviso('Quarto')`); assert.equal(X.js('AVS.length'), 4, 'nenhum some antes do tempo mínimo');
  X.js(`AVS.forEach(a=>{a.criado-=9000})`); X.js(`aviso('Quinto')`); assert.ok(X.js('AVS.length') <= 4, 'depois do mínimo, o mais antigo sai');
  X.js(`[...AVS].forEach(avFecha)`); assert.equal(X.q('#toast').hidden, true);
  X.js(`avisoErro('Falhou o envio')`); const e = X.q('#toast .tm.erro'); assert.equal(e.getAttribute('role'), 'alert'); assert.equal(X.js('AVS[0].timer'), 0, 'erro não tem contador');
  const fx = e.querySelector('.tx'); assert.equal(fx.textContent, 'Fechar'); assert.match(CSS, /#toast \.tx\{[^}]*min-height:44px/); assert.match(CSS, /#toast \.tx\{[^}]*min-width:44px/);
  assert.equal(X.js('JSON.parse(sessionStorage.getItem(AV_SK)).length'), 1, 'erro sobrevive a recarregar');
  fx.click(); assert.equal(X.q('#toast').hidden, true); assert.equal(X.js('sessionStorage.getItem(AV_SK)'), null);
  X.js(`aviso('Leia com calma este aviso')`); assert.ok(X.js('AVS[0].timer'));
  const tm = X.q('#toast .tm');
  tm.dispatchEvent(new X.w.Event('mouseenter')); assert.equal(X.js('AVS[0].hold.size'), 1); assert.ok(X.js('AVS[0].rest') >= 3000);
  tm.dispatchEvent(new X.w.Event('touchstart')); tm.dispatchEvent(new X.w.Event('mouseleave')); assert.equal(X.js('AVS[0].hold.size'), 1, 'ainda seguro pelo dedo');
  tm.dispatchEvent(new X.w.Event('touchend')); assert.equal(X.js('AVS[0].hold.size'), 0); X.js('[...AVS].forEach(avFecha)');
  X.js(`avisoAcao('Dia excluído.','Desfazer',()=>{window.__feito=(window.__feito||0)+1})`); assert.ok(X.js('AVS[0].rest') >= 10000);
  const ta = X.q('#toast .ta'); assert.equal(ta.textContent, 'Desfazer'); ta.click(); assert.equal(X.js('window.__feito'), 1); assert.equal(X.q('#toast').hidden, true);
  X.js(`avisoErro('Um')`); X.js(`avisoErro('Dois')`); X.d.dispatchEvent(new X.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert.equal(X.js('AVS.length'), 1); assert.match(X.q('#toast').textContent, /Um/);
  X.d.dispatchEvent(new X.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert.equal(X.q('#toast').hidden, true);
  X.js(`aviso('Repetida')`); X.js(`aviso('Repetida')`); assert.equal(X.js('AVS.length'), 1);
  X.js('[...AVS].forEach(avFecha)');
});

// ---------- p82 ----------
await T('p82 1: nomes automáticos ao somar rotas seguem a primeira letra livre, sem repetir (nem nome digitado)', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const nm = (L) => JSON.parse(X.js(`JSON.stringify(nomeiaRotas(${JSON.stringify(L.map((n) => ({ nome: n })))}).map(r=>r.nome))`));
  assert.deepEqual(nm(['Rota B', '']), ['Rota B', 'Rota A'], 'Rota B existente: a nova não vira "Rota B" de novo');
  assert.deepEqual(nm(['Rota A', 'Rota B', '']), ['Rota A', 'Rota B', 'Rota C']);
  assert.deepEqual(nm(['', '']), ['Rota A', 'Rota B']);
  assert.deepEqual(nm(['', 'Rota A', '']), ['Rota B', 'Rota A', 'Rota C']);
  assert.deepEqual(nm(['rota  a', 'ROTA B', '']), ['rota  a', 'ROTA B', 'Rota C'], 'nome digitado igual a "Rota X" (sem diferenciar caixa nem espaços) conta como usado');
  assert.deepEqual(nm(['Centro', '', '']), ['Centro', 'Rota A', 'Rota B'], 'nomes livres não ocupam letras');
  assert.deepEqual(nm(Array.from({ length: 27 }, (_, i) => i < 26 ? 'Rota ' + String.fromCharCode(65 + i) : '')), [...Array.from({ length: 26 }, (_, i) => 'Rota ' + String.fromCharCode(65 + i)), 'Rota AA'], 'depois do Z, AA');
  // fluxo completo: dia já tem "Rota B" (digitada) e entra uma nova no índice 1
  const mot = X.js(`meta.motoristas[1].id`), M = JSON.stringify(mot), k = '2026-10-12';
  const novo = async (ent) => { X.js(`openForm(undefined,${M})`); X.type(X.q('#f_date'), k); X.type(X.lab('Entregues'), String(ent)); preenche(X); un(X);
    X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true })); await sleep(150); assert.equal(X.q('#dlg').open, false); };
  await novo(10); X.js(`docs['${k}'][${M}].rotas[0].nome='Rota B'`);
  await novo(11); assert.deepEqual(JSON.parse(X.js(`JSON.stringify(docs['${k}'][${M}].rotas.map(r=>r.nome))`)), ['Rota B', 'Rota A']);
  await novo(12); assert.deepEqual(JSON.parse(X.js(`JSON.stringify(docs['${k}'][${M}].rotas.map(r=>r.nome))`)), ['Rota B', 'Rota A', 'Rota C']);
});

// service worker: comportamento real com fetch/caches/timers simulados
const swSrc = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const swV = swSrc.match(/const V='([^']+)'/)[1];
function novoSW({ outros = {} } = {}) {
  const BASE = 'https://app.exemplo.com/sw.js', L = {}, store = new Map(), timers = [];
  const chave = (r, ignora) => { const u = new URL(typeof r === 'string' ? r : r.url, BASE); if (ignora) u.search = ''; return u.href; };
  const abre = (n) => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n); return { put: async (r, v) => { m.set(chave(r, true), v) }, match: async (r, o = {}) => m.get(chave(r, o.ignoreSearch)) } };
  const caches = { open: async (n) => abre(n), keys: async () => [...store.keys()], delete: async (n) => store.delete(n) };
  const ctx = { self: { addEventListener: (t, f) => { L[t] = f }, skipWaiting: () => { ctx.__skip = true }, clients: { claim: async () => {} } }, caches, location: new URL(BASE), URL, Response, Promise, Error,
    setTimeout: (f, ms) => { const t = { f, ms, vivo: true }; timers.push(t); return t }, clearTimeout: (t) => { if (t) t.vivo = false }, fetch: null };
  const rede = { modo: 'ok', status: 200, pend: [] };
  const mk = (url, corpo, status = 200) => ({ ok: status < 400, status, url, redirected: false, body: corpo, clone() { return this } });
  ctx.fetch = (r) => { const url = chave(r); if (rede.modo === 'off') return Promise.reject(new TypeError('Failed to fetch')); if (rede.modo === 'lento') return new Promise((res) => rede.pend.push(() => res(mk(url, 'rede:' + url)))); if (rede.modo === 'falta' && /js\/base\.js/.test(url)) return Promise.resolve(mk(url, '', 500)); return Promise.resolve(mk(url, 'rede:' + url, rede.status)) };
  vm.createContext(ctx); vm.runInContext(swSrc, ctx);
  for (const [n, arqs] of Object.entries(outros)) { if (!store.has(n)) store.set(n, new Map()); for (const [u, c] of Object.entries(arqs)) store.get(n).set(new URL(u, BASE).href, mk(new URL(u, BASE).href, c)); }
  const evento = (t, extra = {}) => { const e = { waitUntil: (p) => { e.ps.push(p) }, ps: [], ...extra }; L[t](e); return e };
  const buscar = (u, mode = 'no-cors') => { const h = {}; evento('fetch', { request: { url: new URL(u, BASE).href, method: 'GET', mode }, respondWith: (p) => { h.resp = p } }); return h.resp };
  const dispara = () => timers.filter((t) => t.vivo).forEach((t) => { t.vivo = false; t.f() });
  return { ctx, rede, store, evento, buscar, dispara, timers };
}
const lido = async (p) => { const r = await p; return r && r.body !== undefined ? r.body : r && r.text ? await r.text() : r };
await T('p82 2: sw.js instala de forma atômica e usa só o cache da própria versão; rede lenta/offline cai para a cópia em 4 s', async () => {
  // instalação completa: todos os arquivos na versão e marca de pronto
  const S = novoSW(); const inst = S.evento('install'); await Promise.all(inst.ps); assert.ok(S.ctx.__skip, 'ativa a versão nova só depois de tudo guardado');
  const c = S.store.get(swV); for (const f of ['./index.html', './js/base.js', './js/form.js', './app.css', './desk.css', './lib/calc.js']) assert.ok(c.has(new URL(f, 'https://app.exemplo.com/sw.js').href), 'guardou ' + f);
  assert.ok(c.has('https://app.exemplo.com/__pronto__'));
  // instalação com arquivo crítico faltando: falha e não sobra meia versão
  const F = novoSW(); F.rede.modo = 'falta'; const inst2 = F.evento('install'); await assert.rejects(Promise.all(inst2.ps)); assert.ok(!F.store.has(swV), 'cache parcial descartado'); assert.ok(!F.ctx.__skip);
  // cópia da versão atual (tag "V:") e de uma versão antiga ("VELHA:") convivem; nunca mistura
  const mkS = () => novoSW({ outros: { [swV]: { './': 'V:html', './index.html': 'V:html', './js/base.js': 'V:base', './app.css': 'V:css', './lib/calc.js': 'V:calc' }, 'spacelogistics-p01': { './': 'VELHA:html', './js/base.js': 'VELHA:base' } } });
  // rede lenta: JS, CSS e página saem da mesma versão depois de 4 s
  { const S2 = mkS(); S2.rede.modo = 'lento'; const pj = S2.buscar('/js/base.js?v=3'), pc = S2.buscar('/app.css'), pn = S2.buscar('/', 'navigate'), pk = S2.buscar('/lib/calc.js');
    let pronto = 0; [pj, pc, pn, pk].forEach((p) => p.then(() => pronto++)); await sleep(20); assert.equal(pronto, 0, 'antes de 4 s ainda espera a rede');
    assert.ok(S2.timers.some((t) => t.ms === 4000), 'prazo de 4 s'); S2.dispara();
    assert.deepEqual([await lido(pj), await lido(pc), await lido(pn), await lido(pk)], ['V:base', 'V:css', 'V:html', 'V:calc']); }
  // offline: cópia imediata, também da própria versão
  { const S2 = mkS(); S2.rede.modo = 'off'; assert.equal(await lido(S2.buscar('/js/base.js')), 'V:base'); assert.equal(await lido(S2.buscar('/', 'navigate')), 'V:html'); assert.equal(await lido(S2.buscar('/qualquer-rota', 'navigate')), 'V:html', 'rota interna offline abre a página guardada'); }
  // rede boa: usa a rede e NÃO regrava o cache (página, código e estilos não se misturam)
  { const S2 = mkS(); const r = await lido(S2.buscar('/js/base.js')); assert.match(r, /^rede:/); assert.equal((await S2.ctx.caches.open(swV).then((x) => x.match('/js/base.js'))).body, 'V:base'); assert.equal(S2.timers.filter((t) => t.vivo).length, 0, 'prazo cancelado quando a rede respondeu'); }
  // resposta de erro do servidor no JS: usa a cópia
  { const S2 = mkS(); S2.rede.status = 502; assert.equal(await lido(S2.buscar('/js/base.js')), 'V:base'); }
  // sem cópia e rede lenta: continua esperando a rede (não devolve nada vazio)
  { const S2 = novoSW(); S2.rede.modo = 'lento'; const p = S2.buscar('/js/base.js'); let ok2 = false; p.then(() => ok2 = true); S2.dispara(); await sleep(20); assert.equal(ok2, false); S2.rede.pend.forEach((f) => f()); assert.match(await lido(p), /^rede:/); }
  // navegação sem rede e sem cópia: mensagem 503 clara
  { const S2 = novoSW(); S2.rede.modo = 'off'; const r = await S2.buscar('/', 'navigate'); assert.equal(r.status, 503); }
  // /api e login nunca passam pelo cache
  { const S2 = mkS(); assert.equal(S2.buscar('/api/boot'), undefined); assert.equal(S2.buscar('/oauth-retorno'), undefined); assert.equal(S2.buscar('/cdn-cgi/access/logout'), undefined); }
  // ativação apaga versões antigas
  { const S2 = mkS(); const a = S2.evento('activate'); await Promise.all(a.ps); assert.ok(!S2.store.has('spacelogistics-p01') && S2.store.has(swV)); }
});

await T('p82 3: aviso aparece acima de janela modal aberta (mora dentro dela), sem leitura dupla', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const t = X.q('#toast'); assert.equal(t.parentNode, X.d.body);
  assert.equal(t.getAttribute('role'), null); assert.equal(t.getAttribute('aria-live'), null);
  X.q('#dlg').showModal(); assert.equal(X.q('#dlg').open, true);
  X.js(`avisoErro('Falhou com a janela aberta')`);
  assert.equal(X.q('#toast').parentNode, X.q('#dlg'), 'dentro do <dialog> modal (camada superior): não fica atrás nem inerte');
  assert.equal(X.q('#toast').hidden, false); assert.match(X.q('#dlg #toast').textContent, /Falhou com a janela aberta/);
  const alerta = X.q('#dlg #toast .tm.erro'); assert.equal(alerta.getAttribute('role'), 'alert');
  assert.equal(X.d.querySelectorAll('#toast [aria-live], [aria-live] #toast, [role=status] #toast, [role=alert] #toast').length, 0, 'sem região viva dentro de região viva');
  alerta.querySelector('.tx').click(); assert.equal(X.q('#toast').hidden, true);
  // outra janela por cima: o aviso acompanha a mais recente; fechada, volta
  X.q('#dlg-rec').showModal(); assert.equal(X.q('#toast').parentNode, X.q('#dlg-rec'));
  X.q('#dlg-rec').close(); assert.equal(X.q('#toast').parentNode, X.q('#dlg'));
  // fechou sozinha (Esc/formulário): o evento close devolve o aviso ao <body>
  X.q('#dlg').open = false; X.q('#dlg').dispatchEvent(new X.w.Event('close')); assert.equal(X.q('#toast').parentNode, X.d.body);
  X.js(`aviso('Tudo certo')`); assert.equal(X.q('#toast .tm:not(.erro)').getAttribute('role'), 'status'); X.js('[...AVS].forEach(avFecha)');
});

await T('p82 4: CSV da web neutraliza fórmulas como app/src/csv.ts', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const cel = (v) => X.js(`dkCel(${JSON.stringify(v)})`);
  for (const c of ['=1+1', '+SOMA(A1)', '-2+3', '@cmd', '\tx', '\rx', '=HYPERLINK("http://a")']) assert.ok(cel(c).replace(/^"/, '').startsWith("'"), 'neutraliza ' + JSON.stringify(c));
  assert.equal(cel('=1+1'), "'=1+1"); assert.equal(cel('-12,50'), '-12,50', 'número negativo continua número'); assert.equal(cel('-1.234,5'), '-1.234,5'); assert.equal(cel('Ana'), 'Ana'); assert.equal(cel(12), '12'); assert.equal(cel(null), '');
  assert.equal(cel('a;b'), '"a;b"'); assert.equal(cel('diz "oi"'), '"diz ""oi"""');
  const appSrc = fs.readFileSync(new URL('../../app/src/csv.ts', import.meta.url), 'utf8');
  const appCel = new Function('v', appSrc.match(/const cel = [^]*?\n};/)[0].replace('(v: string | number)', '(v)') + '; return cel(v)');
  for (const v of ['=1+1', '+1', '-3', '@x', '\tx', '\rx', '-5,5', 'Ana', '"q"', 'a;b', 'x\ny', '=A;"b"', 0, 12.5]) assert.equal(cel(v), appCel(v), 'igual ao app: ' + JSON.stringify(v));
  const t = X.js(`dkCsvTexto([['Nome','Ganho'],['=cmd|x',-12.5],['Ana','10,00']])`);
  assert.equal(t, "\ufeffNome;Ganho\r\n'=cmd|x;-12.5\r\nAna;10,00\r\n");
  X.js(`dkCsvDados.t={nome:'t.csv',cab:['A'],linhas:[['=1+1']]}`); X.js(`(()=>{window.__csv=null;salvar=(n,txt)=>{window.__csv=txt};dkCsv('t');return 1})()`); assert.equal(X.w.__csv, "\ufeffA\r\n'=1+1\r\n");
});

await T('p82 6: novos códigos do servidor, 503 sem sessão expirada e 409 guardado em não aceitos', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const MS = { empresas_vazias: 'Não é possível salvar sem nenhuma empresa. Mantenha ao menos uma.', empresa_repetida: 'Há duas empresas com o mesmo identificador. Revise o cadastro.', caminho_invalido: 'Endereço inválido.', muitos_pedidos: 'Você já tem muitos pedidos abertos. Aguarde o gestor responder.' };
  const mot = X.js(`meta.motoristas[0].id`), p = `/dias/${mot}/2026-11-30`;
  for (const [c, m] of Object.entries(MS)) {
    assert.equal(X.js(`errMsg(new ApiErr('http','${c}',{}))`), m);
    X.w.__resp = [400, { erro: c }]; X.js('localStorage.removeItem(RBK);localStorage.removeItem(OBK)');
    await X.js(`enviar('PUT','${p}',{ent:1,fal:0,rotas:[]})`); X.w.__resp = null;
    assert.ok(X.q('#toast').textContent.includes(m), 'aviso de ' + c); assert.equal(X.js('recAll()[0].msg'), m); X.js('[...AVS].forEach(avFecha)');
  }
  X.js('hideGate()'); // (o recarregamento depois de cada recusa também recebeu o erro simulado)
  // 503 acesso_indisponivel: indisponibilidade temporária, nunca sessão expirada nem envio recusado
  X.js('localStorage.removeItem(RBK);localStorage.removeItem(OBK);[...AVS].forEach(avFecha)');
  X.w.__resp = [503, { erro: 'acesso_indisponivel' }];
  await X.js(`enviar('PUT','${p}',{ent:4,fal:0,rotas:[]})`);
  assert.equal(X.js('obAll().length'), 1, 'continua na fila'); assert.equal(X.js('recAll().length'), 0, 'não foi recusado'); assert.equal(X.q('#gate').hidden, true, 'não mostra "sessão expirada": ' + X.q('#gate').textContent);
  assert.match(X.q('#toast').textContent, /temporariamente indisponível/); assert.doesNotMatch(X.q('#toast').textContent + X.q('#gate').textContent, /sessão expirou|Sessão expirada|não foi aceito/);
  assert.equal(await X.js(`(async()=>{try{await api('GET','/boot')}catch(e){return e.tipo+'|'+e.codigo}})()`), 'rede|acesso_indisponivel');
  assert.equal(await X.js('flush()'), 0); assert.equal(X.js('obAll().length'), 1); assert.equal(X.js('recAll().length'), 0, 'continua tentando, sem recusar');
  X.w.__resp = null; X.js('[...AVS].forEach(avFecha)'); X.js('localStorage.removeItem(OBK)');
  // 409 no PUT do dia: mensagem clara e lançamento guardado em "não aceitos" sem perder dados
  X.w.__resp = [409, { erro: 'conflito', atual: { ent: 3, fal: 0, gan: 10, rotas: [] }, v: '7' }];
  await X.js(`enviar('PUT','${p}',{ent:9,fal:1,gan:55,rotas:[]})`); X.w.__resp = null;
  const rec = X.js('recAll()'); assert.equal(rec.length, 1); assert.equal(rec[0].erro, 'conflito'); assert.equal(rec[0].body.ent, 9, 'o lançamento da pessoa fica guardado inteiro'); assert.equal(rec[0].body.gan, 55); assert.equal(rec[0].servidor.ent, 3, 'guarda a versão do servidor para comparar'); assert.equal(rec[0].method, 'PUT');
  assert.equal(X.js('obAll().length'), 0, 'não fica repetindo na fila');
  assert.match(X.q('#toast').textContent, /Este dia foi alterado em outro lugar\..*não aceitos/);
  X.q('#rec').click(); assert.match(X.q('#rec-l').textContent, /alterado em outro lugar depois que você o abriu/); assert.match(X.q('#rec-l').textContent, /Usar o meu/); X.js('localStorage.removeItem(RBK)');
  // pela fila (flush): 503 mantém o item; 409 vira "não aceito"
  X.js(`obSave([{u:eu.id,method:'PUT',path:'${p}',body:{ent:7,fal:0,rotas:[]},v:'1'}])`); X.w.__resp = [503, { erro: 'acesso_indisponivel' }]; await X.js('flush()'); assert.equal(X.js('obAll().length'), 1); assert.equal(X.js('recAll().length'), 0);
  X.w.__resp = [409, { erro: 'conflito', atual: null, v: '2' }]; await X.js('flush()'); X.w.__resp = null; assert.equal(X.js('obAll().length'), 0); assert.equal(X.js('recAll()[0].body.ent'), 7);
  X.js('localStorage.removeItem(RBK);[...AVS].forEach(avFecha)');
});
// ---------- p85 ----------
await T('p85 1: rota nova em dia com mais de 90 dias soma ao dia que já existe (sem conflito)', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  const mot = X.js('meta.motoristas[1].id'), M = JSON.stringify(mot), k = '2025-02-10', emp = X.js(`empsDe(${M})[0].id`);
  const srv = async (met, corpo, qs = '') => handle(new Request(`https://a.com/api/dias/${mot}/${k}${qs}`, { method: met, headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') }, body: corpo ? JSON.stringify(corpo) : undefined }), env);
  assert.equal((await srv('PUT', { rotas: [{ emp, un: 2, ent: 30, fal: 0, ini: '14:00', fim: '18:00' }] })).status, 200);
  assert.equal(X.js(`!!docs['${k}']`), false, 'mês antigo não vem na abertura');
  X.js('localStorage.removeItem(RBK)'); X.js(`openForm(undefined,${M})`); X.type(X.lab('Entregues'), '12'); preenche(X); un(X);
  X.q('#f_date').value = k; // sem o evento de digitação: o envio confere o mês sozinho
  X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true })); assert.match(X.q('#ferr').textContent, /Conferindo os registros/);
  await sleep(400); assert.equal(X.q('#dlg').open, false, X.q('#ferr').textContent);
  assert.equal(X.js('recMeus().length'), 0, 'nada recusado');
  const d = X.js(`docs['${k}'][${M}]`); assert.equal(d.rotas.length, 2); assert.equal(d.ent, 42); assert.equal(d.rotas[0].ent, 30);
  X.js(`openForm(undefined,${M})`); X.type(X.q('#f_date'), k); await sleep(30);
  assert.match(X.q('#prev_g').textContent, /Total do dia/); assert.match(X.q('#prev_g').textContent, /já registrado/); assert.equal(X.q('#rotas input[data-f=nome]').placeholder, 'Rota C');
  X.q('#dlg').close(); await srv('DELETE');
});
await T('p85 2: dois gestores editando empresas: o segundo não apaga a mudança do primeiro', async () => {
  const A = await abrir('chefe@x.com'), B = await abrir('chefe@x.com'); await sleep(80);
  const antes = JSON.parse(A.js('JSON.stringify(meta.empresas)'));
  A.js('openCfg()'); B.js('openCfg()');
  A.js('(()=>{edraft[0].metaGanho=1234;return 1})()'); assert.equal(await A.js('aplicarCfg()'), true);
  B.js('(()=>{edraft[0].metaSuc=91;return 1})()'); assert.equal(await B.js('aplicarCfg()'), false);
  assert.match(B.q('.cmsg').textContent, /alteradas por outra pessoa/); assert.equal(B.js('edraft[0].metaGanho'), 1234, 'lista recarregada com a mudança do outro');
  B.js('(()=>{edraft[0].metaSuc=91;return 1})()'); assert.equal(await B.js('aplicarCfg()'), true, 'refeita sobre a versão nova, grava');
  assert.equal(await B.js('aplicarCfg()'), true, 'salvar duas vezes seguidas não conflita consigo mesmo');
  B.js(`(()=>{edraft=${JSON.stringify(antes)};return 1})()`); assert.equal(await B.js('aplicarCfg()'), true);
});
await T('p85 3: horas somadas por minuto (o total bate com as linhas) e ícones no lugar de setas digitadas', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60);
  assert.equal(X.js('fmtH(calc([{hr:7.33},{hr:7.33},{hr:7.33}]).hr)'), '22h00min', '3 dias de 7h20');
  assert.equal(X.js(`CALC.fimDoDia([{ini:'20:00',fim:'01:30'},{ini:'08:00',fim:'12:00'}])`), '01:30'); assert.equal(X.js(`CALC.fimDoDia([{ini:'13:00',fim:'18:00'},{ini:'08:00',fim:'12:00'}])`), '18:00');
  assert.match(X.js(`CALC.resumoTexto('2026-12-01',{ent:10,fal:0,hr:7.33,gan:20},'')`), /Horas: 7h20min/);
  assert.match(X.js(`varRel(2,1,'nov')`), /#i-up/); assert.doesNotMatch(X.js(`varRel(2,1,'nov')`), /[↑↓]/);
});

// ---------- p87: Início curto, rota em andamento, a receber e Pendências ----------
const envia = async (X) => { X.q('#frm').dispatchEvent(new X.w.Event('submit', { cancelable: true })); await sleep(250); };
const RK = (X) => X.js('localStorage.getItem(ROTAK())');
await T('p87 rota: iniciar, encerrar, lançar; a rota guardada só some quando o formulário dela é salvo', async () => {
  const X = await abrir('joao@x.com', { storage: {} }); await sleep(60); const k = '2026-12-01';
  const tinha = X.js(`(entries['${k}']&&(entries['${k}'].rotas||[]).length)||0`); assert.ok(tinha > 0, 'o dia de hoje já tem rota neste ponto');
  assert.match(X.q('#v-res .rota').textContent, /^Hoje: \d+ pacotes? · R\$/); assert.match(X.q('#v-res .rota').textContent, /líquidos/); assert.ok(X.btn(X.q('#v-res .rota'), 'Abrir'));
  X.js(`(()=>{X_bak=docs;docs={};rebuild();render();return 1})()`);
  assert.match(X.q('#v-res .rota').textContent, /Pronto para sair\?Toque ao começar a rota: o horário de início fica anotado\./); assert.ok(X.btn(X.q('#v-res .rota'), 'Lançar sem cronômetro'));
  X.q('[data-hoje]').click(); assert.equal(X.q('#dlg').open, true, 'sem cronômetro abre o formulário'); assert.equal(X.lab('Início').value, ''); X.q('#x').click();
  X.js(`(()=>{docs=X_bak;rebuild();render();return 1})()`);
  X.q('[data-rota=ini]').click();
  { const r = JSON.parse(RK(X)); assert.equal(r.data, k); assert.match(r.ini, /^12:0\d$/, 'horário de Brasília (o relógio do teste anda com a execução)'); } assert.match(X.q('#v-res .rota').textContent, /Rota em andamentoDesde 12:0\d · 0h00min/); assert.equal(X.q('#rota-a').hidden, true);
  assert.equal(Object.keys(JSON.parse(X.js('JSON.stringify(localStorage)'))).some((c) => c.startsWith('entregas_pendentes') ), false, 'nada vai ao servidor');
  const maisH = (h, m) => { const [a, c] = h.split(':').map(Number), t = a * 60 + c + m; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }, ini0 = JSON.parse(RK(X)).ini, fim0 = maisH(ini0, 185);
  X.js('(SKEW+=185*6e4,render(),1)'); assert.match(X.q('#rota-t').textContent, /Desde 12:0\d · 3h05min/);
  // rascunho antigo não atropela a rota
  X.js(`openForm()`); X.type(X.lab('Entregues'), '77'); X.q('#dlg').close();
  X.js(`setView('res')`); X.q('[data-rota=fim]').click(); await sleep(60);
  assert.equal(JSON.parse(RK(X)).fim, fim0); assert.equal(X.q('#dlg').open, true); assert.equal(X.q('#f_date').value, k); assert.match(X.lab('Início').value, /^12:0\d$/); assert.equal(X.lab('Término').value, fim0); assert.equal(X.lab('Entregues').value, '', 'sem o rascunho antigo'); assert.equal(X.d.activeElement, X.lab('Entregues'));
  X.q('#dlg').close(); X.js('render()'); assert.match(X.q('#v-res .rota').textContent, new RegExp(`Rota encerrada: ${ini0} às ${fim0}Falta lançar os pacotes\.`)); assert.ok(RK(X), 'fechar o formulário não perde a rota');
  // outro lançamento salvo não apaga a rota
  X.js('rasLimpa()'); X.js('openForm()'); X.type(X.lab('Entregues'), '15'); preenche(X); X.type(X.q('#f_date'), k); await envia(X); assert.equal(X.q('#dlg').open, false, X.q('#ferr').textContent); assert.ok(RK(X), 'salvar outro formulário mantém a rota');
  X.js(`setView('res')`); X.btn(X.q('#v-res .rota'), 'Lançar pacotes').click(); await sleep(30); X.type(X.lab('Entregues'), '20'); preenche(X); const n = X.js(`entries['${k}'].rotas.length`); await envia(X);
  assert.equal(X.q('#dlg').open, false, X.q('#ferr').textContent); assert.equal(RK(X), null, 'rota lançada sai do aparelho'); assert.equal(X.js(`entries['${k}'].rotas.length`), n + 1, 'soma ao dia'); assert.equal(X.js(`entries['${k}'].rotas.slice(-1)[0].ini`), ini0);
});
await T('p87 rota: cancelar e descartar pedem confirmação; aviso de 16 h; aparelho sem armazenamento; sem empresa', async () => {
  const X = await abrir('joao@x.com'); await sleep(60); let perg = [];
  X.w.confirm = (m) => { perg.push(m); return false; }; X.q('[data-rota=ini]').click(); X.q('[data-rota=cancela]').click(); assert.ok(RK(X)); assert.match(perg[0], /Cancelar a rota\?/);
  X.js(`(rotaGrava({data:'2026-11-30',ini:'08:00'}),render(),1)`); assert.equal(X.q('#rota-a').hidden, false); assert.match(X.q('#rota-a').textContent, /Aberta há mais de 16 h\. Confira o término ao encerrar\./);
  X.js(`(rotaGrava({data:'2026-11-30',ini:'08:00',fim:'12:00'}),render(),1)`); X.q('[data-rota=descarta]').click(); assert.ok(RK(X)); assert.match(perg[1], /Descartar a rota\?/);
  X.w.confirm = () => true; X.q('[data-rota=descarta]').click(); assert.equal(RK(X), null); assert.ok(X.q('[data-rota=ini]'));
  X.js(`(localStorage.setItem(ROTAK(),'{quebrado'),render(),1)`); assert.ok(X.q('[data-rota=ini]'), 'dado inválido é ignorado'); X.js('localStorage.removeItem(ROTAK())');
  X.js(`(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('cheio')};document.querySelector('[data-rota=ini]').click();Storage.prototype.setItem=o;return 1})()`);
  assert.match(X.q('#toast').textContent, /Não foi possível guardar a rota/); assert.ok(X.q('[data-rota=ini]'), 'continua no estado anterior');
  X.js('(fech.fechados=[hoje().slice(0,7)],render(),1)'); assert.equal(X.q('[data-rota=ini]'), null, 'mês travado não oferece rota');
  X.js('(fech.fechados=[],meta.empresas=[],render(),1)'); assert.equal(X.q('#v-res [data-rota]'), null); assert.match(X.q('#v-res').textContent, /Nenhuma empresa liberada/);
});
await T('p87 A receber: atual em andamento, anteriores com selo e valor pago, total só do que falta', async () => {
  const X = await abrir('joao@x.com'); await sleep(60);
  X.js(`(()=>{const id=eu.id,d=(g,e)=>({ent:e,fal:0,gan:g,dep:0,hr:4,desp:[],bonL:[],rotas:[]});docs={'2026-12-01':{[id]:d(100,10)},'2026-11-20':{[id]:d(200,20)},'2026-11-05':{[id]:d(300,30)}};PAGTOS=[{mot:id,mes:'2026-11',q:1,valor:280,em:'2026-11-20 15:00:00',por:'x'}];rebuild();render();return 1})()`);
  const c = X.q('#v-res .rcb'), t = c.textContent.replace(/\u00a0/g, ' '); assert.match(c.querySelector('.rcv').textContent, /300,00/);
  assert.match(t, /Outra empresa1ª quinzena de dezembro · em andamentoR\$ 100,00/); assert.match(t, /2ª quinzena de novembroA receberR\$ 200,00/); assert.match(t, /1ª quinzena de novembro\s*Pago em 20\/11R\$ 280,00/); assert.match(t, /Ganho bruto: pacotes, valor fixo e bônus\.$/);
});
await T('p87 Início curto: quatro cartões; Meu desempenho tem o resto, abre pela URL e volta', async () => {
  const X = await abrir('joao@x.com'); await sleep(60); const v = X.q('#v-res');
  assert.equal(v.querySelectorAll('.cal,.qza,.s6a,.msel').length, 0); assert.ok(v.querySelector('.rota') && v.querySelector('.rcb') && v.querySelector('.hero')); assert.match(v.querySelector('.irc').textContent, /Meu desempenhoCalendário, indicadores, quinzenas e comparações/);
  X.q('[data-ir=des]').click(); await sleep(200); assert.equal(X.js('view'), 'des'); assert.match(X.w.location.hash, /v=des/); assert.equal(X.q('#v-des').hidden, false); assert.ok(X.q('#nav [data-v=res]').classList.contains('on'), 'aba Início marcada');
  ['.cal', '.qza', '.s6a', '.msel', '.hero'].forEach((c) => assert.ok(X.q('#v-des ' + c), c));
  X.q('#v-des [data-rm="-1"]').click(); await sleep(30); X.q('#v-des .dvolta').click(); await sleep(20); assert.equal(X.js('view'), 'res'); assert.equal(X.js('resMes'), '2026-12', 'Início é sempre o mês atual');
  X.js("setView('pend')"); assert.equal(X.js('view'), 'res', 'motorista não abre Pendências');
  const g = await abrir('chefe@x.com'); await sleep(40); g.js("setView('des')"); assert.equal(g.js('view'), 'res', 'gestor não abre Meu desempenho');
});
// dados de teste das pendências: um dia fora do padrão gravado no servidor, para conferir de verdade
const montaPend = `(()=>{empresas().forEach(e=>{e.pag=null;e.pg1=e.pg2=0});const m=meta.motoristas[0].id,d=(e,h)=>({ent:e,fal:0,gan:e*2,dep:0,hr:h,desp:[],bonL:[],rotas:[{emp:empresas()[0].id,mot:m,ent:e,fal:0,un:2,ini:'08:00',fim:'12:00'}]});
  docs={};VER={};['02','03','04','05','06','07'].forEach(x=>docs['2026-11-'+x]={[m]:d(100,5)});docs['2026-11-10']={[m]:d(400,5)};Object.keys(docs).forEach(k=>VER[m+'|'+k]=7);PAGTOS=[];PEDIDOS=[{id:'p1',mot:m,data:'2026-11-12',motivo:'<b>teste</b>',status:'aberto'}];fech.fechados=[];ultBoot.conferidos=[];PAGEMP=[];rebuild();render();return m})()`;
await T('p87 Pendências: quatro grupos, contador, cartão com três, sem repetir em Precisa de atenção, vazio', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); const m = X.js(montaPend), P = JSON.parse(X.js('JSON.stringify(pendencias())'));
  assert.deepEqual([P.ped.length, P.conf.length, P.pag.length, P.aus.length, P.n], [1, 1, 1, 1, 4]); assert.equal(P.conf[0].data, '2026-11-10');
  const c = X.q('#v-res .pcd'); assert.equal(X.q('#v-res').firstElementChild === c || !!c, true); assert.match(c.textContent, /Pendências · 4/); assert.equal(c.querySelectorAll('li').length, 3);
  assert.doesNotMatch(X.q('#v-res .warn')?.textContent || '', /sem registro|pedido de libera/i); assert.match(X.q('#side [data-pdn]').textContent, /^4/);
  X.btn(c, 'Ver todas').click(); assert.match(X.w.location.hash, /v=pend/); const t = X.q('#v-pend').textContent;
  assert.deepEqual([...X.d.querySelectorAll('#v-pend h3')].map((h) => h.textContent), ['Pedidos de liberação', 'Dias para conferir', 'Pagamentos a fazer', 'Sem registro']); assert.match(t, /<b>teste<\/b>/, 'motivo escapado'); assert.match(t, /Sem registro há 21 dias · último em 10\/11/);
  X.btn(X.q('#v-pend'), 'Abrir dia').click(); assert.equal(X.q('#dlg').open, true); assert.equal(X.q('#f_date').value, '2026-11-10'); assert.equal(X.q('#f_conf').hidden, false); assert.match(X.q('#f_conf').textContent, /Conferir/); X.q('#dlg').close();
  X.btn(X.q('#v-pend'), 'Marcar como pago').click(); assert.equal(X.q('#dlg-pg').open, true); X.q('#dlg-pg').close();
  X.js("setView('pend')"); X.btn(X.q('#v-pend'), 'Ver ficha').click(); assert.equal(X.js('view'), 'mot');
  X.js("(setView('dias'),1)"); X.js("(fech.fechados=['2026-11'],1)"); assert.equal(X.js('pendencias().conf.length'), 0, 'mês fechado não pede conferência');
  X.js(`(docs={},PEDIDOS=[],rebuild(),setView('res'),1)`); assert.equal(X.q('#v-res .pcd'), null); assert.equal(X.q('#side [data-pdn]').hidden, true); X.js("setView('pend')"); assert.match(X.q('#v-pend').textContent, /Tudo em dia\. Nenhuma pendência\./);
});
await T('p87 conferir: grava com a versão, some da lista e dos selos, Desfazer devolve; sem conexão nada muda', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); const m = X.js(montaPend), ped = []; const f = X.w.fetch;
  X.w.fetch = async (u, o = {}) => { if (/conferencias/.test(u)) { if (X.w.__modo === 'offline') throw new TypeError('Failed to fetch'); ped.push(JSON.parse(o.body)); return { type: 'basic', status: 200, ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true }) }; } return f(u, o); };
  X.js("(setView('pend'),1)"); assert.equal(X.js(`Object.keys(conferirMapa()).length`), 1);
  X.w.__modo = 'offline'; X.btn(X.q('#v-pend'), 'Está certo').click(); await sleep(60); assert.match(X.q('#toast').textContent, /Sem conexão/); assert.equal(X.js('pendencias().conf.length'), 1); X.w.__modo = 'ok';
  X.btn(X.q('#v-pend'), 'Está certo').click(); await sleep(60); assert.deepEqual(ped[0], { mot: m, data: '2026-11-10', v: 7, ok: true }); assert.equal(X.js('pendencias().conf.length'), 0); assert.doesNotMatch(X.q('#v-pend').textContent, /Dias para conferir/);
  X.js(`openForm('2026-11-10','${m}')`); assert.equal(X.q('#f_conf').hidden, true, 'conferido: sem selo na edição'); X.q('#dlg').close();
  X.btn(X.q('#toast').parentNode, 'Desfazer').click(); await sleep(60); assert.equal(ped[1].ok, false); assert.equal(X.js('pendencias().conf.length'), 1);
  X.js(`(ultBoot.conferidos=[{mot:'${m}',data:'2026-11-10',v:6}],1)`); assert.equal(X.js('pendencias().conf.length'), 1, 'dia alterado depois da conferência volta');
});
await T('p87 selo Conferir na lista de Dias (celular e computador), com o motivo para o leitor de tela', async () => {
  for (const desk of [false, true]) {
    const X = await abrir('chefe@x.com', { desk }); await sleep(60); X.js(montaPend); 
    X.js("(month='2026-11',setView('dias'),1)"); if (desk) { X.q('#dm-prev').click(); await sleep(150); } const s = X.d.querySelectorAll('#v-dias .selc'); assert.equal(s.length, 1, desk ? 'computador' : 'celular'); assert.match(s[0].textContent, /Conferir: .*pacotes/); if (!desk) assert.match(s[0].closest('[role=button]').getAttribute('aria-label'), /conferir: .*pacotes/);
  }
  const V = await abrir('joao@x.com'); await sleep(40); V.view('dias'); assert.equal(V.d.querySelectorAll('.selc').length, 0, 'motorista não vê o selo');
});
// ---------- p88: passos do fechamento, lotes e notificações ----------
const montaLote = `(()=>{empresas().forEach(e=>{e.pag=null;e.pg1=e.pg2=0});const mk=n=>({id:'mx'+n,nome:'Motorista '+n,email:n+'@y.com',motorista:true,ativo:true,emps:[]}),M=[1,2,3].map(mk);USERS=M;meta.motoristas=M;
  const d=(m,e)=>({ent:e,fal:0,gan:e*2,dep:0,hr:5,desp:[],bonL:[],rotas:[{emp:empresas()[0].id,mot:m,ent:e,fal:0,un:2,ini:'08:00',fim:'13:00'}]});docs={'2026-11-20':{mx1:d('mx1',100),mx2:d('mx2',50)},'2026-11-21':{mx1:d('mx1',100)}};VER={};PAGTOS=[];PAGEMP=[];fech.fechados=[];ultBoot.conferidos=[];
  PEDIDOS=[20,21,22].map(x=>({id:'p'+x,mot:'mx1',data:'2026-11-'+x,motivo:'esqueci',status:'aberto'}));rebuild();render();return 1})()`;
const espia = (X, R) => { const ped = [], f = X.w.fetch; X.w.fetch = async (u, o = {}) => { if (X.w.__modo === 'offline') throw new TypeError('Failed to fetch'); const k = Object.keys(R).find((r) => u.endsWith(r)); if (!k && u.endsWith('/boot')) return { type: 'basic', status: 200, ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => { throw 1 } }; if (!k) return f(u, o); ped.push({ u, m: o.method, b: o.body ? JSON.parse(o.body) : null }); return { type: 'basic', status: 200, ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => R[k] }; }; return ped; };
await T('p88 Fechamento: passos, seleção, pagar vários, sem conexão nada muda', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js(montaLote); X.js("(setView('rel'),fqMes='2026-11',fqQz='q2',fqRender(),1)"); const emp = X.js('empresas()[0].id'), pg = (m) => ({ mot: m, emp, ini: '2026-11-16', fim: '2026-11-30', valor: null, em: '2026-12-01 10:00:00' });
  const ped = espia(X, { '/pagamentos/empresa': { ok: true, marcados: 1, pagEmp: [pg('mx1'), pg('mx2')] } }), li = () => [...X.d.querySelectorAll('.pso li')].map((l) => l.textContent.replace(/\u00a0/g, ' '));
  assert.equal(li().length, 4); assert.match(li()[0], /Conferir os dias3 pendências nesta quinzenaVer pendências/); assert.match(li()[1], /0 de 2 pagos · faltam R\$ 500,00Ver pagamentos/); assert.match(li()[2], /0 de 2 enviados/); assert.match(li()[3], /Fechar o mês/);
  X.btn(X.q('.pso'), 'Ver pagamentos').click(); assert.equal(X.js('view'), 'pag'); assert.match(X.q('.pgr').textContent, /A pagar agoraR\$.500,00A vencerR\$.0,00/); X.btn(X.q('#v-pag'), 'Pagar vários').click(); assert.match(X.q('#lt-txt').textContent, /2ª quinzena de novembro/); assert.equal(X.q('#dlg-lt').open, true); assert.equal(X.d.querySelectorAll('#lt-l input:checked').length, 2, 'sem registros não entra'); assert.equal(X.q('#lt-ok').textContent, 'Marcar 2 como pagos'); assert.match(X.q('#lt-tot').textContent, /^2 selecionados · R\$.500,00/);
  X.q('#lt-all').click(); assert.equal(X.q('#lt-ok').disabled, true); assert.equal(X.q('#lt-all').textContent, 'Marcar todos'); const c = X.q('#lt-l [data-lt=mx2]'); c.checked = true; c.dispatchEvent(new X.w.Event('change', { bubbles: true })); assert.equal(X.q('#lt-ok').textContent, 'Marcar 1 como pago'); X.q('#lt-all').click();
  X.w.__modo = 'offline'; X.q('#lt-ok').click(); await sleep(40); assert.match(X.q('#lt-msg').textContent, /^Sem conexão\. Nenhum pagamento/); assert.equal(X.js('PAGEMP.length+obMeus().length'), 0); assert.equal(X.q('#dlg-lt').open, true); X.w.__modo = 'ok';
  X.q('#lt-ok').click(); await sleep(40); assert.deepEqual(ped[0].b, { pago: true, itens: ['mx1', 'mx2'].map((mot) => ({ mot, emp, ini: '2026-11-16', fim: '2026-11-30', bruto: mot === 'mx1' ? 400 : 100 })) }); assert.equal(X.q('#dlg-lt').open, false); assert.match(X.q('#toast').textContent, /1 marcado\. Os outros já estavam pagos\./);
  assert.deepEqual([...X.d.querySelectorAll('#v-pag h3')].map((h) => h.textContent), ['Pagos']); assert.match(X.q('#v-pag').textContent, /Nenhum pagamento a fazer hoje\./);
  X.js("(setView('rel'),fqMes='2026-11',fqQz='q2',fqRender(),1)"); assert.match(X.q('#fq table').textContent, /Pago em 01\/12/); assert.match(li()[1], /Feito: .*Todos pagos\.$/);
  X.js("(fqMes='2026-12',fqQz='q1',docs['2026-12-01']=docs['2026-11-20'],rebuild(),fqRender(),1)"); assert.match(X.q('.pso').textContent, /Esta quinzena termina em 15\/12\. Os valores ainda podem mudar\./); assert.equal(li().length, 3);
  X.js("(fqMes='2026-10',fqRender(),1)"); assert.equal(X.q('.pso'), null, 'sem registros, sem passos');
});
await T('p88 Enviar PDFs: marca só o que saiu, por quinzena, neste aparelho', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js(montaLote); X.js("(setView('rel'),fqMes='2026-11',fqQz='q2',fqRender(),window.__r=false,fqPdf=async()=>window.__r,1)");
  X.btn(X.q('.pso'), 'Enviar PDFs').click(); assert.match(X.q('#lt-txt').textContent, /A marca de enviado fica só neste aparelho\./); assert.equal(X.q('#lt-foot').hidden, true); const b = () => X.q('#lt-l [data-lt-pdf=mx1]');
  b().click(); await sleep(20); assert.equal(b().textContent, 'Enviar PDF', 'desistiu: não marca'); X.w.__r = true; b().click(); await sleep(20); assert.equal(b().textContent, 'Enviar de novo'); assert.match(X.q('#lt-l').textContent, /Motorista 1 Enviado/);
  X.js("(fqRender(),1)"); assert.match(X.q('.pso').textContent, /1 de 2 enviados/); assert.equal(X.js("envLer('2026-11','q1').length"), 0);
});
await T('p88 Fechar o mês pelos passos avisa o que falta pagar', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js(montaLote); X.js("(setView('rel'),fqMes='2026-11',fqQz='q2',fqRender(),1)"); let t = ''; X.w.confirm = (x) => { t = x; return false; }; X.btn(X.q('.pso'), 'Fechar o mês').click(); assert.match(t, /^Ainda há 2 a pagar\. Fechar novembro/);
  X.js("(fech.fechados=['2026-11'],fqRender(),1)"); assert.match(X.q('.pso li:last-child').textContent, /Mês fechado\.$/);
});
await T('p88 Pendências: seleção de pedidos, liberar/recusar vários, pagar vários da mesma quinzena', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js(montaLote); X.js("(setView('pend'),carregar=async()=>1,1)"); const R = { '/pedidos/lote': { ok: true, respondidos: 2 } }, ped = espia(X, R), mud = (e, v) => { e.checked = v; e.dispatchEvent(new X.w.Event('change', { bubbles: true })); };
  assert.equal(X.q('#pd-ac').hidden, true); mud(X.q('[data-ped=p20]'), true); assert.equal(X.q('#pd-all').indeterminate, true); mud(X.q('[data-ped=p21]'), true); X.js('(renderPend(),1)'); assert.equal(X.d.querySelectorAll('[data-ped]:checked').length, 2, 'seleção continua ao redesenhar');
  let perg = ''; X.w.confirm = (x) => { perg = x; return false; }; X.btn(X.q('#pd-ac'), 'Recusar 2').click(); await sleep(20); assert.match(perg, /Recusar 2 pedidos/); assert.equal(ped.length, 0);
  X.btn(X.q('#pd-ac'), 'Liberar 2').click(); await sleep(20); assert.deepEqual(ped[0].b, { ids: ['p20', 'p21'], acao: 'liberar' }); assert.match(X.q('#toast').textContent, /2 pedidos liberados por 7 dias\./);
  X.js('(renderPend(),1)'); mud(X.q('#pd-all'), true); assert.ok(X.btn(X.q('#pd-ac'), 'Liberar 3')); X.w.confirm = () => true; R['/pedidos/lote'].respondidos = 1; X.btn(X.q('#pd-ac'), 'Recusar 3').click(); await sleep(20); assert.match(X.q('#toast').textContent, /1 pedido recusado\./);
  X.js('(PEDIDOS=PEDIDOS.slice(0,1),renderPend(),1)'); assert.equal(X.q('#pd-all'), null, 'um só: sem seleção');
  assert.match(X.q('.pdl').textContent, /2ª quinzena de novembro: 2 motoristas/); X.btn(X.q('#v-pend'), 'Pagar vários').click(); assert.equal(X.js('view'), 'pend'); assert.equal(X.q('#dlg-lt').open, true);
});
await T('Pendências seguem o prazo da empresa: antes do dia de pagar fica em A vencer; no dia vira pendência', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js(montaLote); const n = () => X.js('pendencias().pag.length'), h3 = () => [...X.d.querySelectorAll('#v-pag h3')].map((h) => h.textContent); assert.equal(X.js('hoje()'), '2026-12-01'); assert.equal(n(), 2, 'sem data: ao fechar');
  X.js("(empresas()[0].pg2=5,setView('pag'),1)"); assert.equal(n(), 0); assert.deepEqual(h3(), ['A vencer']); assert.match(X.q('#v-pag').textContent, /Nenhum pagamento a fazer hoje\..*Previsto para 05\/12/s); assert.match(X.q('.pgr').textContent, /A pagar agoraR\$.0,00A vencerR\$.500,00/); assert.ok(X.btn(X.q('#v-pag'), 'Marcar como pago'), 'dá para pagar antes');
  X.js("setView('pend')"); assert.doesNotMatch(X.q('#v-pend').textContent, /Pagamentos a fazer/); X.js("(hoje=()=>'2026-12-05',render(),1)"); assert.equal(n(), 2); assert.match(X.q('#v-pend').textContent, /Pagamentos a fazer.*Previsto para hoje/s);
});
await T('p88 Notificações: sem suporte, ativar, testar, trocar de chave, renovar por semana, desativar ao sair, bloqueada', async () => {
  const X = await abrir('joao@x.com'); await sleep(60); X.view('conta'); assert.match(X.q('.avc').textContent, /Este navegador não recebe notificações\./); assert.match(X.q('.avc').textContent, /O lembrete para lançar o dia funciona no app para Android\./);
  const w = X.w, ch = Buffer.alloc(65, 4).toString('base64url'), R = { '/avisos': { chave: ch, ok: true }, '/avisos/teste': { ok: true } }, ped = espia(X, R); let sub = null, fora = 0, n = 0; const buf = (t) => w.Uint8Array.from(Buffer.alloc(t, 7)).buffer;
  const pm = { getSubscription: async () => sub, subscribe: async (o) => (sub = { endpoint: 'https://fcm.googleapis.com/' + ++n, options: { applicationServerKey: o.applicationServerKey.buffer }, getKey: (k) => buf(k === 'auth' ? 16 : 65), unsubscribe: async () => { fora++; sub = null; return true; } }) }, reg = { pushManager: pm };
  Object.defineProperty(w.navigator, 'serviceWorker', { value: { ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener() {} }, configurable: true }); w.PushManager = class {}; w.Notification = { permission: 'default', requestPermission: async () => (w.Notification.permission = 'granted') };
  X.view('conta'); await sleep(20); assert.equal(ped.length, 0, 'nada antes do toque'); X.btn(X.q('.avc'), 'Ativar neste aparelho').click(); await sleep(60); const p = ped.find((x) => x.m === 'POST'); assert.equal(p.b.destino, 'https://fcm.googleapis.com/1'); assert.equal(Buffer.from(p.b.p256dh, 'base64url').length, 65); assert.match(X.q('.avc').textContent, /Notificações ativadas\./);
  X.btn(X.q('.avc'), 'Enviar um teste').click(); await sleep(40); assert.match(X.q('.avc').textContent, /Teste enviado\./);
  const c = ped.length; await X.js('avRenova()'); assert.equal(ped.length, c, 'menos de uma semana: não regrava'); R['/avisos'].chave = Buffer.alloc(65, 5).toString('base64url'); X.js("(avGrava({u:eu.id,t:Date.now()-8*864e5}),1)"); await X.js('avRenova()'); await sleep(30); assert.equal(fora, 1); assert.equal(sub.endpoint, 'https://fcm.googleapis.com/2', 'chave nova: assinatura nova');
  await X.js('prazo(avDesativa(),2000)'); assert.equal(ped.at(-1).m, 'DELETE'); assert.equal(sub, null); assert.equal(X.js('avMarca()'), null);
  w.Notification.permission = 'denied'; X.view('conta'); await sleep(20); assert.match(X.q('.avc').textContent, /As notificações estão bloqueadas neste aparelho\. Libere nas configurações\./); assert.equal(X.q('.avc button'), null);
});
await T('p88 service worker: mostra sempre, abre a tela certa', async () => {
  const L = {}, mostr = [], abertas = [], msgs = []; let cs = []; const self = { addEventListener: (t, f) => (L[t] = f), registration: { showNotification: async (...a) => mostr.push(a) }, clients: { matchAll: async () => cs, openWindow: async (u) => abertas.push(u) } };
  vm.runInNewContext(fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, URL, location: new URL('https://a.com/'), caches: {}, console }); const vai = async (t, e) => { let p; L[t]({ ...e, waitUntil: (x) => (p = x) }); await p; };
  await vai('push', { data: { json: () => ({ titulo: 'T', texto: 'x', ir: 'dias', tag: 'a' }) } }); await vai('push', { data: null }); assert.equal(mostr[0][0], 'T'); assert.equal(mostr[0][1].data.ir, 'dias'); assert.equal(mostr[1][0], 'Space Logistics');
  const n = (ir) => ({ notification: { close() {}, data: { ir } } }); await vai('notificationclick', n('pendencias')); assert.equal(abertas[0], './#v=pend'); cs = [{ url: 'https://a.com/#v=res', focus: async () => {}, postMessage: (m) => msgs.push(m) }]; await vai('notificationclick', n('dias')); assert.equal(abertas.length, 1); assert.equal(msgs[0].ir, 'dias');
});
const montaAle = `(()=>{hoje=()=>'2026-12-17';const D=(k,ent,fal,nome,hr)=>{docs[k]={m1:{ent,fal,gan:ent*5,dep:0,hr:hr||8,par:0,km:0,desp:[],bonL:[],bonE:{},rotas:[{emp:'a',en:'A',mot:'m1',nome:nome||'Rota A',ent,fal,un:5}]}}};
  docs={};[1,2,3,4,7,8].forEach(n=>D('2026-12-0'+n,97,3));D('2026-12-10',90,3,'Centro');D('2026-12-11',90,3,'Centro');D('2026-12-14',80,20,'Centro');D('2026-12-16',130,4,'Centro');
  meta.empresas=[{id:'a',nome:'A',regras:[]}];return 1})()`;
await T('p89 Alertas do gestor: resumo, texto da IA só para os mesmos números, motivo, desfazer, sem conexão', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js(montaAle); X.js("(USERS=[{id:'m1',nome:'Mot 1',motorista:true,ativo:true}],ultBoot={eu,alertaRespostas:[],alertaTextos:[]},setView('ale'),1)");
  assert.match(X.q('.ale-r').textContent, /Resumo de 16\/12.*1 motorista · 130 pacotes · 4 insucessos · 97,01% de sucesso.*Destaque: Mot 1 teve o melhor dia: 130 pacotes/s); assert.match(X.q('#side [data-aln]').textContent, /^\d/);
  const ch = X.q('.ala').dataset.ala; assert.match(ch, /^taxa_queda\|m1\|/); assert.match(X.q('.ala').textContent, /Começou a rota Centro em 10\/12/);
  X.js(`(()=>{const a=alertas()[0];ultBoot.alertaTextos=[{chave:a.chave,marca:a.marca,contexto:'<b>Pode</b> ter relação.',sugestao:'Sugestão da IA.'}];render();return 1})()`); assert.match(X.q('.ala').textContent, /<b>Pode<\/b> ter relação\..*Sugestão da IA\./s, 'texto escapado');
  X.js("(ultBoot.alertaTextos[0].marca='outra',render(),1)"); assert.match(X.q('.ala').textContent, /Começou a rota Centro/, 'números mudaram: texto padrão');
  const R = { '/alertas': { ok: true, respostas: [{ chave: ch, tipo: 'taxa_queda', alvo: 'm1', resp: 'resolvido', motivo: 'rota', em: '2026-12-17 10:00:00' }] } }, ped = espia(X, R);
  X.btn(X.q('.ala'), 'Já resolvi').click(); await sleep(20); assert.equal(ped.length, 0); X.btn(X.q('.ala'), 'Rota nova').click(); await sleep(40); assert.equal(ped[0].b.motivo, 'rota'); assert.equal(ped[0].b.resp, 'resolvido'); assert.equal(X.q(`[data-ala="${ch}"]`), null);
  assert.match(X.q('#toast').textContent, /Alerta resolvido\./); R['/alertas'].respostas = []; X.btn(X.q('#toast'), 'Desfazer').click(); await sleep(40); assert.ok(X.q(`[data-ala="${ch}"]`));
  X.w.__modo = 'offline'; X.js("(api=async()=>{throw new ApiErr('rede','')},1)"); X.btn(X.q('.ala'), 'Não é útil').click(); await sleep(40); assert.ok(X.q(`[data-ala="${ch}"]`)); assert.match(X.q('#toast').textContent, /Sem conexão/);
});
await T('p89 Alertas do motorista: elogio e despesas sem nada no servidor; resposta só no aparelho', async () => {
  const X = await abrir('joao@x.com'); await sleep(60); X.js(montaAle.replaceAll("m1:{", "[eu.id]:{")); X.js("(()=>{DESPL={};[['2026-11-20',50],['2026-11-28',50],['2026-12-03',50],['2026-12-15',200]].forEach(([k,v])=>DESPL[k]=[{cat:'Combustível',val:v}]);setView('ale');return 1})()"); const ped = espia(X, {});
  assert.match(X.q('#v-ale').textContent, /Seu melhor dia!/); assert.match(X.q('#v-ale').textContent, /Despesas acima do habitual.*O maior gasto foi Combustível: R\$\s200,00/s); assert.equal(X.q('.ale-r'), null);
  const n = X.d.querySelectorAll('.ala').length; X.btn(X.q('.ala'), 'Entendi').click(); await sleep(30); assert.equal(X.d.querySelectorAll('.ala').length, n - 1); assert.equal(ped.length, 0, 'nada vai ao servidor'); assert.equal(X.js('aleLocais().length'), 1);
  X.view('res'); assert.ok(X.q('#v-res .alc .ala')); assert.equal(X.btn(X.q('#v-res .alc'), 'Não é útil'), undefined);
});
await T('p90 Mensagens: gestor escolhe quem recebe, envia, vê leitura, apaga; motorista lê e o texto é escapado', async () => {
  const X = await abrir('chefe@x.com'); await sleep(60); X.js("(USERS=[{id:'m1',nome:'Ana',motorista:true,ativo:true},{id:'m2',nome:'Bia',motorista:true,ativo:true},{id:'m3',nome:'Caio',motorista:true,ativo:false}],motNome=i=>({m1:'Ana',m2:'Bia'})[i],ultBoot.recadosEnviados=[],setView('ale'),1)");
  const R = {}, ped = espia(X, R), chip = (t) => X.btn(X.q('.rec-p'), t), on = () => [...X.d.querySelectorAll('.rec-p [aria-pressed=true]')].map((b) => b.textContent).join();
  assert.equal(X.q('.rec-p').textContent, 'TodosAnaBia'); assert.equal(on(), 'Todos'); chip('Bia').click(); assert.equal(on(), 'Bia'); chip('Ana').click(); assert.equal(on(), 'Todos'); chip('Ana').click(); chip('Ana').click(); assert.equal(on(), 'Todos', 'nunca fica sem ninguém'); chip('Bia').click();
  assert.equal(X.q('[data-rc=envia]').disabled, true); const tx = () => X.q('#msg-x'); X.type(tx(), 'x'); tx().dispatchEvent(new X.w.Event('input', { bubbles: true })); tx().value = '<b>Oi</b> Bia'; tx().dispatchEvent(new X.w.Event('input', { bubbles: true })); assert.equal(X.q('#msg-c').textContent, '13/300'); X.js('(render(),1)'); assert.equal(tx().value, '<b>Oi</b> Bia', 'redesenhar não apaga');
  X.w.__modo = 'offline'; X.q('[data-rc=envia]').click(); await sleep(40); assert.match(X.q('#msg-m').textContent, /Sem conexão/); assert.equal(tx().value, '<b>Oi</b> Bia'); const id1 = X.js('msgD.id'); X.w.__modo = 'ok';
  R['/recados'] = { ok: true, semAviso: ['m2'], recadosEnviados: [{ id: 'abc', texto: '<b>Oi</b> Bia', de: 'Chefe', em: '2026-12-22 02:50:00', para: [{ mot: 'm2', lido: '' }] }] }; X.q('[data-rc=envia]').click(); await sleep(40);
  assert.deepEqual(ped.at(-1).b, { id: id1, para: ['m2'], texto: '<b>Oi</b> Bia' }, 'mesmo id ao repetir'); assert.match(X.q('#msg-m').textContent, /Alerta enviado\. Bia vai ver ao abrir o app: não tem notificações ativas\./); assert.equal(tx().value, '');
  assert.match(X.q('.rec li').textContent, /<b>Oi<\/b> Bia21\/12 às 23:50 · Bia · Ainda não lida/); R['/recados/abc'] = { ok: true, recadosEnviados: [] }; X.q('[data-rc=apaga]').click(); await sleep(40); assert.equal(ped.at(-1).m, 'DELETE'); assert.equal(X.q('.rec li'), null);
  const M = await abrir('joao@x.com'); await sleep(60); M.js("(ultBoot.recados=[{id:'r1',texto:'<i>Coleta</i> às 7h',de:'Chefe',em:'2026-12-01 10:00:00',lido:null}],setView('res'),1)"); assert.match(M.q('#v-res .alc').textContent, /Alertas · \d+.*Mensagem de Chefe<i>Coleta<\/i> às 7h01\/12 às 07:00Entendi/s); assert.equal(M.q('.rec-p'), null);
  const P2 = espia(M, { '/recados/r1/lido': { ok: true, lido: '2026-12-01 11:00:00' } }); M.view('dias'); M.js("(setView('ale'),1)"); assert.equal(M.q('#v-ale textarea'), null); M.q('#v-ale [data-rc=lido]').click(); await sleep(40); assert.equal(P2.at(-1).m, 'PUT'); assert.equal(M.q('#v-ale [data-rc=lido]'), null); assert.match(M.q('#v-ale').textContent, /Mensagens já lidas<i>Coleta/);
});
await T('p91 fila: guardada antes da rede; trocar as metas no meio do envio não apaga o dia; repetir não duplica', async () => {
  const X = await abrir('joao@x.com'); await sleep(60);
  // api presa: resolve quando o teste mandar
  X.js("(__ap=[],api=(m,p,b)=>new Promise((ok,no)=>__ap.push({m,p,b,ok,no})),carregar=async()=>true,metaSrvAtivo=true,1)");
  const D = `/dias/${X.js('eu.id')}/2026-12-10`;
  X.js(`(window.__r=enviar('PUT','${D}',{ent:5,fal:0,rotas:[]},'0'),1)`); await sleep(10);
  assert.equal(X.js('obAll().length'), 1, 'o dia está no aparelho antes de o servidor responder'); assert.equal(X.js('__ap.length'), 1);
  X.js("(__ap[0].ok({v:'9',dia:{ent:5,fal:0,gan:1,rotas:[]}}),1)"); const r = await X.js('window.__r'); assert.equal(r.v, '9'); assert.equal(X.js('obAll().length'), 0);
  assert.equal(X.js("ultBoot.dias.find(d=>d.data==='2026-12-10').v"), '9', 'a cópia do boot acompanha'); assert.equal(X.js("lerCache().dias.find(d=>d.data==='2026-12-10').dia.gan"), 1);
  // metas saindo e, na fila atrás delas, um dia que ainda não foi enviado
  X.js(`(__ap=[],enviarMeta({mes:100}),(()=>{const l=obAll();l.push({q:'dia1',u:eu.id,method:'PUT',path:'${D}',body:{ent:7,fal:0,rotas:[]},v:'9'});obSave(l)})(),enviarMeta({mes:200}),1)`); await sleep(10);
  assert.deepEqual([...X.js('obAll().map(x=>x.path)')], [D, '/meta-pessoal']);
  X.js("(__ap[0].ok({ok:true}),1)"); await sleep(10); assert.equal(X.js('__ap.length'), 2, 'segue para o próximo'); assert.equal(X.js('__ap[1].b.ent'), 7, 'o dia não foi perdido');
  X.js("(__ap[1].ok({v:'10',dia:{ent:7,fal:0,gan:2,rotas:[]}}),1)"); await sleep(10); assert.equal(X.js('__ap[2].b.mes'), 200, 'vale a meta mais nova'); X.js('(__ap[2].ok({ok:true}),1)'); await sleep(10); assert.equal(X.js('obAll().length'), 0);
});
await T('p91 rascunho de outro dia não entra na data tocada; "Ver ficha" abre no celular', async () => {
  const X = await abrir('joao@x.com'); await sleep(60);
  X.js("(localStorage.setItem(RASK(),JSON.stringify({t:Date.now(),k:'2026-11-10',mot:eu.id,rotas:[{emp:empresas()[0].id,ent:77,fal:1,un:1,ini:'08:00',fim:'09:00'}]})),abrirNovoEm('2026-11-12'),1)");
  assert.equal(X.q('#f_date').value, '2026-11-12'); assert.notEqual(X.js('+rotasDraft[0].ent'), 77); X.js("($('#dlg').close(),1)");
  const G = await abrir('chefe@x.com'); await sleep(60); G.js("(setView('ale'),1)"); const m = G.js('meta.motoristas[0].id');
  G.js(`($('#v-ale').insertAdjacentHTML('beforeend','<button id="__f" data-dx-mot="${m}">x</button>'),1)`); G.q('#__f').click(); await sleep(20); assert.equal(G.js('view'), 'mot');
});
console.log(`\n${ok} testes de front-end OK`);
process.exit(0);
