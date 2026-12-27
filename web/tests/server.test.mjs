import assert from 'node:assert/strict';
import { handle, _manutencao, _limpaLimite } from '../server/api.js';
import { novoD1, comVersao } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';

// relógio fixo: "hoje" (Brasília) = 2026-12-01; dias anteriores são retroativos para o motorista
const _t0 = Date.now(), _agora = Date.now; Date.now = () => Date.UTC(2026, 11, 1, 15, 0, 0) + (_agora() - _t0);
const TEAM = 'equipe.cloudflareaccess.com', AUD = 'aud123';
const em = criarEmissor(TEAM, AUD);
const realFetch = globalThis.fetch; let jwksHits = 0;
// jwksFalha = host cujo /certs falha (rede fora do ar); emissores extras por host em emPorHost
const emPorHost = {}; let jwksFalha = '';
globalThis.fetch = async (u, ...r) => {
  if (!String(u).includes('/cdn-cgi/access/certs')) return realFetch(u, ...r);
  jwksHits++; const host = new URL(String(u)).hostname;
  if (jwksFalha && host === jwksFalha) throw new TypeError('fetch failed');
  return new Response(JSON.stringify((emPorHost[host] || em).jwks));
};

const env = { DB: novoD1(new URL('../schema.sql', import.meta.url).pathname), TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, GESTOR_INICIAL: 'chefe@x.com', PERMITIR_DATA_FUTURA: '1' };
const call = async (email, method, path, body, hdr = {}) => {
  if (!hdr['x-sem-v']) path = comVersao(env.DB, method, path);
  delete hdr['x-sem-v'];
  const h = { 'x-app': '1', 'content-type': 'application/json', ...hdr };
  if (email) h['cf-access-jwt-assertion'] = em.emitir(email);
  const r = await handle(new Request('https://app.exemplo.com' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), env);
  return { s: r.status, j: await r.json() };
};
const semGatilhos = (d) => { for (const r of d._db.prepare("SELECT name FROM sqlite_master WHERE type='trigger'").all()) d._db.exec('DROP TRIGGER ' + r.name); };
const nomesGatilhos = (d) => d._db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name").all().map((x) => x.name);
let ok = 0; const T = async (nome, f) => { _limpaLimite(); await f(); ok++; console.log('✓', nome); };

await T('sem token → 401', async () => assert.equal((await call(null, 'GET', '/api/boot')).s, 401));
await T('token com assinatura de outra chave → 401', async () => {
  const t = em.emitir('chefe@x.com', {}, 'k1', em.outra);
  const r = await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': t } }), env);
  assert.equal(r.status, 401);
});
await T('aud errado / expirado / iss errado → 401', async () => {
  for (const ex of [{ aud: ['outro'] }, { exp: 1 }, { iss: 'https://evil.com' }]) {
    const r = await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com', ex) } }), env);
    assert.equal(r.status, 401, JSON.stringify(ex));
  }
});
await T('e-mail desconhecido → 403 sem_acesso', async () => { const r = await call('ninguem@x.com', 'GET', '/api/boot'); assert.equal(r.s, 403); assert.equal(r.j.erro, 'sem_acesso'); assert.equal(r.j.email, 'ninguem@x.com'); });
await T('gestor inicial é criado no 1º acesso', async () => { const r = await call('chefe@x.com', 'GET', '/api/boot'); assert.equal(r.s, 200); assert.equal(r.j.eu.gestor, true); assert.equal(r.j.eu.motorista, false); });
await T('JWKS em cache (1 busca)', async () => assert.equal(jwksHits, 1));
await T('escrita sem x-app → 403 csrf', async () => assert.equal((await call('chefe@x.com', 'PUT', '/api/config', {}, { 'x-app': '0' })).j.erro, 'csrf'));

const cfg = { empresas: [
  { id: 'ea', nome: 'Empresa A', un: 4.5, regras: [{ dia: -1, min: 70, tipo: 'fixo', val: 50, modo: 'cond' }], metaGanho: 5000, metaSuc: 98 },
  { id: 'eb', nome: 'Empresa B', un: 5 }], ganho: 9000, suc: 97 };
await T('gestor salva config', async () => { const r = await call('chefe@x.com', 'PUT', '/api/config', cfg); assert.equal(r.s, 200); assert.equal(r.j.config.empresas.length, 2); });

let idJoao, idMaria;
await T('gestor cria motoristas (valida empresa e perfil)', async () => {
  assert.equal((await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'joao@x.com', nome: 'João', motorista: true, emps: [] })).j.erro, 'motorista_sem_empresa');
  assert.equal((await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'invalido', motorista: true, emps: ['ea'] })).j.erro, 'email_invalido');
  assert.equal((await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'z@x.com' })).j.erro, 'sem_perfil');
  let r = await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'JOAO@x.com', nome: 'João', motorista: true, emps: ['ea', 'fantasma'], veic: 'Fiorino', placa: 'abc1d23' }); assert.equal(r.s, 200); idJoao = r.j.id;
  r = await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'maria@x.com', nome: 'Maria', motorista: true, emps: ['eb'] }); idMaria = r.j.id;
  assert.equal((await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'joao@x.com', motorista: true, emps: ['ea'] })).j.erro, 'email_ja_cadastrado');
  const l = (await call('chefe@x.com', 'GET', '/api/usuarios')).j.usuarios.find((u) => u.id === idJoao);
  assert.deepEqual(l.emps, ['ea']); assert.equal(l.placa, 'ABC1D23'); assert.equal(l.email, 'joao@x.com');
});
await T('motorista não acessa rotas de gestor', async () => {
  for (const [m, p, b] of [['GET', '/api/usuarios'], ['PUT', '/api/config', cfg], ['POST', '/api/usuarios', { email: 'a@b.co', gestor: true }], ['GET', '/api/backup'], ['DELETE', '/api/usuarios/' + idMaria]])
    assert.equal((await call('joao@x.com', m, p, b)).j.erro, 'so_gestor', p);
});
const dia = (emp, ent) => ({ rotas: [{ nome: 'R1', emp, en: 'x', mot: 'FORJADO', un: 4.5, ent, fal: 2, ini: '08:00', fim: '12:30' }], desp: [{ cat: 'Combustível', val: 40, mot: 'FORJADO' }, { cat: 'Hack', val: 5 }], gan: ent * 4.5, bonL: [{ m: 'FORJADO', e: emp, v: 0 }], ent });
await T('motorista grava o próprio dia; mot é forçado', async () => {
  const r = await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-01`, dia('ea', 80)); assert.equal(r.s, 200);
  assert.equal(r.j.dia.rotas[0].mot, idJoao); assert.deepEqual(r.j.dia.desp, [], 'servidor ignora despesas'); assert.equal(r.j.dia.bonL[0].m, idJoao); assert.equal(r.j.dia.dep, 0);
});
await T('motorista não grava para outro nem em empresa não liberada', async () => {
  assert.equal((await call('joao@x.com', 'PUT', `/api/dias/${idMaria}/2026-12-01`, dia('eb', 10))).j.erro, 'so_proprios_dados');
  assert.equal((await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-02`, dia('eb', 10))).j.erro, 'empresa_nao_liberada');
  assert.equal((await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-02`, dia('xx', 10))).j.erro, 'empresa_invalida');
  assert.equal((await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-13-xx`, dia('ea', 10))).j.erro, 'data_invalida');
  assert.equal((await call('joao@x.com', 'DELETE', `/api/dias/${idMaria}/2026-12-01`)).j.erro, 'so_proprios_dados');
});
await T('gestor grava dia da Maria', async () => { assert.equal((await call('chefe@x.com', 'PUT', `/api/dias/${idMaria}/2026-12-01`, dia('eb', 60))).s, 200); });
await T('conflito de versão: 409 sem sobrescrever; reenvio igual e cliente antigo passam', async () => {
  const p = `/api/dias/${idMaria}/2026-12-08`, c = (ent) => ({ rotas: [{ emp: 'eb', ent, fal: 0 }] });
  let r = await call('chefe@x.com', 'PUT', p + '?v=0', c(10)); assert.equal(r.s, 200, JSON.stringify(r.j)); const v1 = r.j.v; assert.ok(v1 && v1 !== '0');
  r = await call('chefe@x.com', 'PUT', p + '?v=' + encodeURIComponent(v1), c(20)); assert.equal(r.s, 200); const v2 = r.j.v; assert.notEqual(v2, v1);
  r = await call('chefe@x.com', 'PUT', p + '?v=' + encodeURIComponent(v1), c(99)); assert.equal(r.s, 409); assert.equal(r.j.erro, 'conflito'); assert.equal(r.j.atual.ent, 20);
  assert.equal((await call('chefe@x.com', 'PUT', p + '?v=' + encodeURIComponent(v1), c(20))).s, 200, 'mesmo conteúdo já gravado');
  assert.equal((await call('chefe@x.com', 'DELETE', p + '?v=' + encodeURIComponent(v1))).s, 409);
  r = await call('chefe@x.com', 'PUT', p, c(30), { 'x-sem-v': 1 }); assert.equal(r.s, 409, 'sem v em dia existente'); assert.equal(r.j.erro, 'conflito'); assert.equal(r.j.atual.ent, 20);
  assert.equal((await call('chefe@x.com', 'DELETE', p)).s, 200);
});
await T('boot do motorista: só os dele, sem metas, sem e-mails alheios', async () => {
  const r = (await call('joao@x.com', 'GET', '/api/boot')).j;
  assert.equal(r.dias.length, 1); assert.equal(r.dias[0].mot, idJoao);
  assert.deepEqual(r.config.empresas.map((e) => e.id), ['ea']); assert.equal(r.config.empresas[0].metaGanho, 0); assert.equal(r.config.empresas[0].metaSuc, 98);
  assert.equal(r.usuarios.length, 1); assert.equal(r.usuarios[0].email, undefined); assert.equal(r.eu.gestor, false);
  assert.ok(!JSON.stringify(r).includes('maria@x.com'));
});
await T('boot do gestor: tudo', async () => { const r = (await call('chefe@x.com', 'GET', '/api/boot')).j; assert.equal(r.dias.length, 2); assert.equal(r.usuarios.length, 3); assert.equal(r.config.empresas[0].metaGanho, 5000); });

// ---------- recálculo no servidor, 90 dias, fechamento, histórico ----------
let idCar;
await T('servidor recalcula ganho: motorista não consegue forjar preço, bônus nem ganho', async () => {
  let r = await call('chefe@x.com', 'POST', '/api/usuarios', { email: 'carlos@x.com', nome: 'Carlos', motorista: true, emps: ['ea'] }); idCar = r.j.id;
  const forjado = { rotas: [{ emp: 'ea', un: 99, fx: 77, bex: 500, ent: 80, fal: 0, ini: '08:00', fim: '12:00', hr: 99 }], gan: 99999, bon: 99999, hr: 99, dep: -500, desp: [{ cat: 'Outros', val: -50 }] };
  r = await call('carlos@x.com', 'PUT', `/api/dias/${idCar}/2026-12-02`, forjado); assert.equal(r.s, 200);
  const d = r.j.dia; // 80 × 4,50 + R$ 50 (regra de 70 pacotes), sem bônus manual, horas pelo relógio
  assert.equal(d.rotas[0].un, 4.5); assert.equal(d.rotas[0].fx, 0); assert.equal(d.rotas[0].bex, 0); assert.equal(d.bon, 50); assert.equal(d.gan, 410); assert.equal(d.hr, 4); assert.equal(d.dep, 0);
  r = await call('carlos@x.com', 'PUT', `/api/dias/${idCar}/2026-12-03`, { rotas: [{ emp: 'ea', ent: -30, fal: -1 }] }); assert.equal(r.j.dia.ent, 0); assert.equal(r.j.dia.gan, 0);
});
await T('gestor pode ajustar preço/bônus manual; motorista depois mantém o preço combinado', async () => {
  let r = await call('chefe@x.com', 'PUT', `/api/dias/${idCar}/2026-12-04`, { rotas: [{ emp: 'ea', un: 5, bex: 20, ent: 10, fal: 0 }] });
  assert.equal(r.j.dia.rotas[0].un, 5); assert.equal(r.j.dia.rotas[0].bex, 20); assert.equal(r.j.dia.gan, 70);
  r = await call('carlos@x.com', 'PUT', `/api/dias/${idCar}/2026-12-04`, { rotas: [{ emp: 'ea', un: 1, bex: 999, ent: 12, fal: 1 }] });
  assert.equal(r.j.dia.rotas[0].un, 5); assert.equal(r.j.dia.rotas[0].bex, 20); assert.equal(r.j.dia.gan, 80);
});
await T('remover uma rota não passa preço nem bônus para a seguinte', async () => {
  const p = `/api/dias/${idCar}/2026-12-22`;
  const g = { rotas: [{ emp: 'ea', un: 7, bex: 30, ent: 10, fal: 0, ini: '08:00', fim: '10:00' }, { emp: 'ea', un: 3, bex: 0, ent: 10, fal: 0, ini: '11:00', fim: '12:00' }] };
  assert.equal((await call('chefe@x.com', 'PUT', p, g)).s, 200);
  const r = await call('carlos@x.com', 'PUT', p, { rotas: [g.rotas[1]] }); assert.equal(r.s, 200);
  assert.equal(r.j.dia.rotas[0].un, 3); assert.equal(r.j.dia.rotas[0].bex, 0);
  assert.equal((await call('chefe@x.com', 'DELETE', p)).s, 200);
});
await T('desfazer exclusão: o motorista recupera preço e bônus definidos pelo gestor', async () => {
  const p = `/api/dias/${idCar}/2026-12-23`, g = { rotas: [{ emp: 'ea', un: 7, bex: 30, ent: 10, fal: 0, ini: '08:00', fim: '10:00' }] };
  assert.equal((await call('chefe@x.com', 'PUT', p, g)).s, 200);
  assert.equal((await call('carlos@x.com', 'DELETE', p)).s, 200);
  const r = await call('carlos@x.com', 'PUT', p, g); assert.equal(r.s, 200);
  assert.equal(r.j.dia.rotas[0].un, 7); assert.equal(r.j.dia.rotas[0].bex, 30);
  assert.equal((await call('chefe@x.com', 'DELETE', p)).s, 200);
});
await T('boot traz só os últimos 90 dias; meses antigos vêm por /api/dias', async () => {
  assert.equal((await call('chefe@x.com', 'PUT', `/api/dias/${idCar}/2025-01-10`, { rotas: [{ emp: 'ea', ent: 20, fal: 0 }] })).s, 200);
  let b = (await call('chefe@x.com', 'GET', '/api/boot')).j;
  assert.ok(!b.dias.some((d) => d.data === '2025-01-10')); assert.ok(b.meses.includes('2025-01')); assert.ok(b.desde > '2025-01-10');
  const x = (await call('chefe@x.com', 'GET', '/api/dias?de=2025-01-01&ate=2025-01-31')).j.dias; assert.equal(x.length, 1); assert.equal(x[0].data, '2025-01-10');
  assert.equal((await call('chefe@x.com', 'GET', '/api/dias?de=2025-02-01&ate=2025-01-01')).j.erro, 'periodo_invalido');
  assert.equal((await call('chefe@x.com', 'GET', '/api/dias?de=2020-01-01&ate=2026-01-01')).j.erro, 'periodo_grande');
  // motorista só enxerga o próprio histórico
  const m = (await call('joao@x.com', 'GET', '/api/dias?de=2025-01-01&ate=2025-01-31')).j.dias; assert.equal(m.length, 0);
  b = (await call('carlos@x.com', 'GET', '/api/boot')).j; assert.ok(!b.dias.some((d) => d.data === '2025-01-10')); assert.ok(b.meses.includes('2025-01'));
  const c = (await call('carlos@x.com', 'GET', '/api/dias?de=2025-01-01&ate=2025-01-31')).j.dias; assert.equal(c.length, 1);
});
await T('fechamento de mês: motorista bloqueado; gestor segue editando; liberação por dia, semana e mês', async () => {
  assert.equal((await call('carlos@x.com', 'PUT', '/api/fechamento/2026-12', { fechado: true })).j.erro, 'so_gestor');
  assert.equal((await call('chefe@x.com', 'PUT', '/api/fechamento/2026-99', { fechado: true })).j.erro, 'mes_invalido');
  assert.equal((await call('chefe@x.com', 'PUT', '/api/fechamento/2026-12', { fechado: true })).s, 200);
  const pw = (d, ent = 10) => call('carlos@x.com', 'PUT', `/api/dias/${idCar}/${d}`, { rotas: [{ emp: 'ea', ent, fal: 0 }] });
  assert.equal((await pw('2026-12-09')).j.erro, 'mes_fechado'); // quarta-feira
  assert.equal((await call('carlos@x.com', 'DELETE', `/api/dias/${idCar}/2026-12-02`)).j.erro, 'mes_fechado');
  assert.equal((await pw('2026-11-20')).j.erro, 'retroativo'); // mês aberto, mas dia anterior a hoje
  assert.equal((await pw('2026-12-30')).j.erro, 'mes_fechado');
  assert.equal((await call('chefe@x.com', 'PUT', `/api/dias/${idCar}/2026-12-09`, { rotas: [{ emp: 'ea', ent: 5, fal: 0 }] })).s, 200); // gestor edita mês fechado
  // dia
  let r = await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: idCar, escopo: 'dia', data: '2026-12-09' }); assert.equal(r.j.ini, '2026-12-09'); assert.equal(r.j.fim, '2026-12-09');
  assert.equal((await pw('2026-12-09', 7)).s, 200); assert.equal((await pw('2026-12-10')).j.erro, 'mes_fechado');
  // semana (domingo a sábado): 09/12/2026 é quarta → 06/12 a 12/12
  r = await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: idCar, escopo: 'semana', data: '2026-12-09' }); assert.equal(r.j.ini, '2026-12-06'); assert.equal(r.j.fim, '2026-12-12');
  assert.equal((await pw('2026-12-12')).s, 200); assert.equal((await pw('2026-12-13')).j.erro, 'mes_fechado'); assert.equal((await pw('2026-12-05')).j.erro, 'mes_fechado');
  const idSem = r.j.id;
  // mês inteiro, para todos
  r = await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: '*', escopo: 'mes', data: '2026-12-20' }); assert.equal(r.j.ini, '2026-12-01'); assert.equal(r.j.fim, '2026-12-31');
  assert.equal((await pw('2026-12-14')).s, 200); assert.equal((await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-20`, dia('ea', 10))).s, 200);
  const idMes = r.j.id;
  // boot informa meses fechados e liberações (motorista vê só as dele/gerais)
  const b = (await call('carlos@x.com', 'GET', '/api/boot')).j; assert.deepEqual(b.fechamento.fechados, ['2026-12']); assert.equal(b.fechamento.liberacoes.length, 3);
  const bg = (await call('chefe@x.com', 'GET', '/api/boot')).j; assert.equal(bg.fechamento.liberacoes.length, 3);
  // revogar volta a bloquear
  for (const id of [idMes, idSem]) assert.equal((await call('chefe@x.com', 'DELETE', '/api/liberacoes/' + id)).s, 200);
  assert.equal((await pw('2026-12-14')).j.erro, 'mes_fechado'); assert.equal((await pw('2026-12-09', 8)).s, 200); // a do dia 09 continua
  assert.equal((await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: 'fantasma', escopo: 'dia', data: '2026-12-09' })).j.erro, 'motorista_inexistente');
  assert.equal((await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: idCar, escopo: 'ano', data: '2026-12-09' })).j.erro, 'escopo_invalido');
  assert.equal((await call('carlos@x.com', 'POST', '/api/liberacoes', { mot: idCar, escopo: 'dia', data: '2026-12-09' })).j.erro, 'so_gestor');
  // liberação vencida não vale
  await env.DB.prepare("UPDATE liberacoes SET expira=datetime('now','-1 day')").run();
  assert.equal((await pw('2026-12-09', 9)).j.erro, 'mes_fechado');
  // reabrir o mês
  assert.equal((await call('chefe@x.com', 'PUT', '/api/fechamento/2026-12', { fechado: false })).s, 200); assert.equal((await pw('2026-12-14')).s, 200);
});
await T('lançamento retroativo: motorista só com liberação do gestor; hoje e futuro seguem livres', async () => {
  const pw = (d) => call('carlos@x.com', 'PUT', `/api/dias/${idCar}/${d}`, { rotas: [{ emp: 'ea', ent: 7, fal: 0 }] });
    assert.equal((await pw('2026-12-01')).s, 200, 'hoje');
  assert.equal((await pw('2026-12-05')).s, 200, 'futuro');
  assert.equal((await pw('2026-11-25')).j.erro, 'retroativo');
  assert.equal((await call('carlos@x.com', 'DELETE', `/api/dias/${idCar}/2026-11-25`)).j.erro, 'retroativo');
  assert.equal((await call('chefe@x.com', 'PUT', `/api/dias/${idCar}/2026-11-25`, { rotas: [{ emp: 'ea', ent: 3, fal: 0 }] })).s, 200, 'gestor lança retroativo');
  assert.equal((await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: idCar, escopo: 'dia', data: '2026-11-25' })).s, 200);
  assert.equal((await pw('2026-11-25')).s, 200, 'liberado');
  assert.equal((await pw('2026-11-24')).j.erro, 'retroativo', 'só o dia liberado');
  assert.equal((await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-11-25`, dia('ea', 5))).j.erro, 'retroativo', 'outro motorista não herda');
});
await T('pedido de liberação: motorista pede, gestor libera ou recusa; /boot traz o "hoje" oficial', async () => {
  const b = (await call('chefe@x.com', 'GET', '/api/boot')).j; assert.equal(b.hoje, '2026-12-01'); assert.ok(b.agora > 0); assert.deepEqual(b.pedidos, []);
  assert.equal((await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-12-02' })).j.erro, 'nao_precisa_de_liberacao', 'futuro não precisa');
  assert.equal((await call('chefe@x.com', 'POST', '/api/pedidos', { data: '2026-11-10' })).j.erro, 'so_motorista');
  assert.equal((await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-11-10' })).j.erro, 'motivo_obrigatorio', 'motivo é obrigatório');
  assert.equal((await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-11-10', motivo: '  ' })).j.erro, 'motivo_obrigatorio');
  let r = await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-11-10', motivo: 'Esqueci de lançar' }); assert.equal(r.s, 200); const pid = r.j.id;
  assert.equal((await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-11-10', motivo: 'Esqueci de lançar' })).j.repetido, true, 'não duplica pedido aberto');
  assert.equal((await call('carlos@x.com', 'GET', '/api/boot')).j.pedidos.length, 1);
  assert.equal((await call('chefe@x.com', 'GET', '/api/boot')).j.pedidos[0].motivo, 'Esqueci de lançar');
  assert.equal((await call('carlos@x.com', 'POST', `/api/pedidos/${pid}`, { acao: 'liberar' })).j.erro, 'so_gestor');
  assert.equal((await call('chefe@x.com', 'POST', `/api/pedidos/${pid}`, { acao: 'x' })).j.erro, 'acao_invalida');
  assert.equal((await call('chefe@x.com', 'POST', `/api/pedidos/${pid}`, { acao: 'liberar' })).s, 200);
  assert.equal((await call('carlos@x.com', 'PUT', `/api/dias/${idCar}/2026-11-10`, { rotas: [{ emp: 'ea', ent: 4, fal: 0 }] })).s, 200, 'liberado');
  assert.equal((await call('chefe@x.com', 'GET', '/api/boot')).j.pedidos.length, 0);
  r = await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-11-11', motivo: 'Sem sinal' }); const p2 = r.j.id;
  assert.equal((await call('chefe@x.com', 'POST', `/api/pedidos/${p2}`, { acao: 'recusar' })).s, 200);
  assert.equal((await call('carlos@x.com', 'GET', '/api/boot')).j.pedidos.find((x) => x.id === p2).status, 'recusado');
  assert.equal((await call('carlos@x.com', 'PUT', `/api/dias/${idCar}/2026-11-11`, { rotas: [{ emp: 'ea', ent: 4, fal: 0 }] })).j.erro, 'retroativo');
  // liberação feita pela tela de liberações também fecha o pedido aberto
  await call('carlos@x.com', 'POST', '/api/pedidos', { data: '2026-11-12', motivo: 'Celular quebrou' });
  await call('chefe@x.com', 'POST', '/api/liberacoes', { mot: idCar, escopo: 'semana', data: '2026-11-12' });
  assert.equal((await call('chefe@x.com', 'GET', '/api/boot')).j.pedidos.length, 0);
});
await T('manutenção apaga o que venceu; /saude (gestor) e erro com identificador', async () => {
  await env.DB.prepare("INSERT INTO liberacoes (id,mot_id,escopo,ini,fim,expira) VALUES ('velha','x','dia','2020-01-01','2020-01-01','2020-01-08 00:00:00')").run();
  await env.DB.prepare("INSERT INTO auditoria (em,acao,resumo) VALUES ('2020-01-01 00:00:00','x','velha')").run();
  await _manutencao(env);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM liberacoes WHERE id='velha'").first()).c, 0);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE resumo='velha'").first()).c, 0);
  assert.equal((await call('carlos@x.com', 'GET', '/api/saude')).j.erro, 'so_gestor');
  const h = (await call('chefe@x.com', 'GET', '/api/saude')).j; assert.equal(h.ok, true); assert.equal(h.esquema.dias_sem_km, true); assert.equal(h.esquema.dias_sem_json, true); assert.ok(h.linhas.dias >= 1);
  const ruim = { ...env, DB: { prepare() { throw new Error('banco caiu'); }, batch() { throw new Error('banco caiu'); } } };
  const orig = console.error; let log = ''; console.error = (x) => { log += x; };
  const rr = await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), ruim); console.error = orig;
  const jr = await rr.json(); assert.equal(rr.status, 500); assert.equal(jr.erro, 'erro_interno'); assert.match(jr.id, /^e[0-9a-f]{10}$/); assert.ok(log.includes(jr.id));
});

await T('histórico de edições: quem, quando, o quê; só gestor vê; reenvio igual não duplica', async () => {
  assert.equal((await call('carlos@x.com', 'GET', '/api/auditoria')).j.erro, 'so_gestor');
  let a = (await call('chefe@x.com', 'GET', `/api/auditoria?mot=${idCar}&data=2026-12-04`)).j.itens;
  assert.equal(a.length, 2); assert.equal(a[0].por_nome, 'Carlos'); assert.match(a[0].resumo, /Editou o dia: .*pacotes de 10 para 12/); assert.equal(a[1].por_nome, 'chefe'); assert.match(a[1].resumo, /Criou o dia: 10 pacotes, ganho R\$ 70,00/);
  assert.ok(a[0].em && a[0].acao === 'dia');
  const n0 = (await call('chefe@x.com', 'GET', '/api/auditoria?limite=200')).j.itens.length;
  await call('carlos@x.com', 'PUT', `/api/dias/${idCar}/2026-12-04`, { rotas: [{ emp: 'ea', ent: 12, fal: 1 }] });
  assert.equal((await call('chefe@x.com', 'GET', '/api/auditoria?limite=200')).j.itens.length, n0);
  const todos = (await call('chefe@x.com', 'GET', '/api/auditoria?limite=200')).j.itens.map((i) => i.acao);
  for (const k of ['fechar', 'reabrir', 'liberar', 'revogar', 'usuario']) assert.ok(todos.includes(k), k);
  const pag = (await call('chefe@x.com', 'GET', '/api/auditoria?limite=3')).j; assert.equal(pag.itens.length, 3); assert.equal(pag.mais, true);
  assert.equal((await call('chefe@x.com', 'GET', `/api/auditoria?antes=${pag.itens[2].id}&limite=1`)).j.itens[0].id < pag.itens[2].id, true);
});
await T('recalcular bônus no servidor registra no histórico', async () => {
  const cfg2 = JSON.parse(JSON.stringify(cfg)); cfg2.empresas[0].regras = [{ dia: -1, min: 70, tipo: 'fixo', val: 80, modo: 'cond' }];
  assert.equal((await call('chefe@x.com', 'PUT', '/api/config', cfg2)).s, 200);
  let r = await call('chefe@x.com', 'POST', '/api/recalcular'); assert.equal(r.s, 200); assert.ok(r.j.alterados >= 1);
  const d = (await call('chefe@x.com', 'GET', '/api/dias?de=2026-12-02&ate=2026-12-02')).j.dias.find((x) => x.mot === idCar).dia; assert.equal(d.bon, 80); assert.equal(d.gan, 440);
  assert.ok((await call('chefe@x.com', 'GET', `/api/auditoria?mot=${idCar}&data=2026-12-02`)).j.itens.some((i) => /Recalculou o bônus/.test(i.resumo)));
  assert.equal((await call('chefe@x.com', 'POST', '/api/recalcular')).j.alterados, 0);
  assert.equal((await call('carlos@x.com', 'POST', '/api/recalcular')).j.erro, 'so_gestor');
  assert.ok((await call('chefe@x.com', 'GET', '/api/auditoria?limite=200')).j.itens.some((i) => i.acao === 'config' && /Empresa A: regras de bônus/.test(i.resumo)));
  assert.equal((await call('chefe@x.com', 'PUT', '/api/config', cfg)).s, 200);
  await call('chefe@x.com', 'POST', '/api/recalcular');
});
await T('limpeza do bloco: remove os dias e o usuário de teste', async () => {
  const ds = [...(await call('chefe@x.com', 'GET', '/api/dias?de=2025-01-01&ate=2025-12-31')).j.dias, ...(await call('chefe@x.com', 'GET', '/api/dias?de=2026-01-01&ate=2026-12-31')).j.dias].filter((x) => x.mot === idCar);
  for (const x of ds) assert.equal((await call('chefe@x.com', 'DELETE', `/api/dias/${idCar}/${x.data}`)).s, 200);
  await env.DB.prepare("INSERT OR IGNORE INTO pedidos_liberacao (id,mot_id,data,motivo) VALUES ('px',?,'2026-01-05','teste')").bind(idCar).run();
  assert.equal((await call('chefe@x.com', 'DELETE', '/api/usuarios/' + idCar)).s, 200);
  for (const t of ['pedidos_liberacao', 'liberacoes']) assert.equal((await env.DB.prepare(`SELECT COUNT(*) c FROM ${t} WHERE mot_id=?`).bind(idCar).first()).c, 0, 'excluir o usuário leva junto ' + t);
  await call('joao@x.com', 'DELETE', `/api/dias/${idJoao}/2026-12-20`);
});
await T('apagar empresa da config remove associação', async () => {
  await call('chefe@x.com', 'PUT', '/api/config', { ...cfg, empresas: [cfg.empresas[0]] });
  const l = (await call('chefe@x.com', 'GET', '/api/usuarios')).j.usuarios.find((u) => u.id === idMaria); assert.deepEqual(l.emps, []);
  await call('chefe@x.com', 'PUT', '/api/config', cfg); // restaura empresas
  await call('chefe@x.com', 'PUT', '/api/usuarios/' + idMaria, { email: 'maria@x.com', nome: 'Maria', motorista: true, emps: ['eb'] });
});
await T('desativado perde o acesso', async () => {
  assert.equal((await call('chefe@x.com', 'PUT', '/api/usuarios/' + idMaria, { email: 'maria@x.com', nome: 'Maria', motorista: true, emps: ['eb'], ativo: false })).s, 200);
  assert.equal((await call('maria@x.com', 'GET', '/api/boot')).j.erro, 'inativo');
  await call('chefe@x.com', 'PUT', '/api/usuarios/' + idMaria, { email: 'maria@x.com', nome: 'Maria', motorista: true, emps: ['eb'], ativo: true });
  assert.equal((await call('maria@x.com', 'GET', '/api/boot')).s, 200);
});
await T('proteções: último gestor, auto-remoção, excluir com registros', async () => {
  const eu = (await call('chefe@x.com', 'GET', '/api/boot')).j.eu.id;
  assert.equal((await call('chefe@x.com', 'PUT', '/api/usuarios/' + eu, { email: 'chefe@x.com', gestor: false, motorista: true, emps: ['ea'] })).j.erro, 'nao_remover_proprio_gestor');
  assert.equal((await call('chefe@x.com', 'DELETE', '/api/usuarios/' + eu)).j.erro, 'nao_remover_proprio_gestor');
  const r = await call('chefe@x.com', 'DELETE', '/api/usuarios/' + idJoao); assert.equal(r.j.erro, 'tem_registros'); assert.equal(r.j.dias, 1);
});
await T('gestor que também é motorista: promover João a gestor', async () => {
  assert.equal((await call('chefe@x.com', 'PUT', '/api/usuarios/' + idJoao, { email: 'joao@x.com', nome: 'João', gestor: true, motorista: true, emps: ['ea'] })).s, 200);
  const r = (await call('joao@x.com', 'GET', '/api/boot')).j; assert.equal(r.dias.length, 2); assert.equal(r.eu.gestor, true);
  // 2 gestores agora: chefe pode ser rebaixado por João? (não pode a si mesmo, mas João pode)
  assert.equal((await call('joao@x.com', 'PUT', '/api/usuarios/' + (await call('chefe@x.com', 'GET', '/api/boot')).j.eu.id, { email: 'chefe@x.com', gestor: false, motorista: true, emps: ['ea'] })).s, 200);
  assert.equal((await call('chefe@x.com', 'GET', '/api/usuarios')).j.erro, 'so_gestor');
});
await T('backup v3 ida e volta + importação v2', async () => {
  const b = (await call('joao@x.com', 'GET', '/api/backup')).j; assert.equal(b.v, 3); assert.equal(b.dias.length, 2);
  const r = await call('joao@x.com', 'POST', '/api/backup', b); assert.equal(r.j.dias, 2);
  const v2 = { v: 2, e: { '2026-11-05': { rotas: [{ emp: 'ea', ent: 30, un: 4.5 }], gan: 135 }, '2026-11-06': { ent: 40, fal: 1, gan: 230, bon: 50, un: 4.5 }, 'lixo': {} }, m: {} };
  const r2 = await call('joao@x.com', 'POST', '/api/backup', { modo: 'v2', motorista: idMaria, ...v2 }); assert.equal(r2.j.dias, 2);
  const lg = (await call('joao@x.com', 'GET', '/api/boot')).j.dias.find((d) => d.data === '2026-11-06' && d.mot === idMaria).dia;
  assert.equal(lg.rotas.length, 1); assert.equal(lg.rotas[0].emp, 'ea'); assert.equal(lg.bonL[0].v, 50); assert.equal(lg.rotas[0].un, 4.5);
  assert.equal((await call('joao@x.com', 'POST', '/api/backup', { modo: 'v2', motorista: 'nao', ...v2 })).j.erro, 'motorista_inexistente');
});
await T('DEV_EMAIL só vale em localhost', async () => {
  const e2 = { ...env, DEV_EMAIL: 'joao@x.com' };
  let r = await handle(new Request('https://app.exemplo.com/api/boot'), e2); assert.equal(r.status, 401);
  r = await handle(new Request('http://localhost:8788/api/boot'), e2); assert.equal(r.status, 200);
});
await T('config de exemplo não passa por produção', async () => {
  const r = await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': 'a.b.c' } }), { ...env, TEAM_DOMAIN: 'SUA-EQUIPE.cloudflareaccess.com', POLICY_AUD: 'COLE-AQUI' });
  assert.equal(r.status, 500);
});
await T('despesas nunca ficam no D1 nem chegam ao gestor (dia, boot, /dias, backup, histórico)', async () => {
  await env.DB.prepare("INSERT INTO usuarios (id,email,nome,gestor,motorista,ativo) VALUES ('ug2','g2@x.com','G2',1,0,1)").run();
  const cols = async (t) => (await env.DB.prepare(`PRAGMA table_info(${t})`).all()).results.map((c) => c.name);
  for (const t of ['dias', 'dia_rotas', 'dia_bonus']) { const c = await cols(t); assert.equal(c.some((x) => /desp|^dep$|json|obs/.test(x)), false, 'sem coluna de despesas/json em ' + t); }
  const a = await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-09`, { ...dia('ea', 100), dep: 99 });
  assert.equal(a.s, 200); assert.deepEqual(a.j.dia.desp, []); assert.equal(a.j.dia.dep, 0);
  const aud = (await env.DB.prepare('SELECT antes,depois,resumo FROM auditoria').all()).results.map((r) => (r.antes || '') + (r.depois || '') + r.resumo).join('|');
  assert.equal(/"desp":\[\{|despesas/.test(aud), false, 'histórico sem despesas');
  const vistos = [
    (await call('g2@x.com', 'GET', '/api/boot')).j.dias, (await call('joao@x.com', 'GET', '/api/boot')).j.dias,
    (await call('g2@x.com', 'GET', '/api/dias?de=2026-12-01&ate=2026-12-31')).j.dias,
    (await call('g2@x.com', 'GET', '/api/backup')).j.dias,
  ];
  for (const [qi, L] of vistos.entries()) { assert.ok(L.length > 0, 'lista vazia #' + qi); assert.equal(JSON.stringify(L).includes('Multa'), false); L.forEach((d) => { assert.deepEqual(d.dia.desp, []); assert.equal(d.dia.dep, 0); }); }
  // restaurar backup/importar antigo com despesas também não grava
  const bk = (await call('g2@x.com', 'GET', '/api/backup')).j; bk.dias[0].dia.desp = [{ cat: 'Multa', val: 50 }]; bk.dias[0].dia.dep = 50;
  assert.equal((await call('g2@x.com', 'POST', '/api/backup', bk)).s, 200);
  assert.equal(JSON.stringify((await call('g2@x.com', 'GET', '/api/backup')).j).includes('Multa'), false);
  // texto antigo do histórico é limpo na leitura
  await env.DB.prepare("INSERT INTO auditoria (por_id,por_nome,acao,resumo) VALUES ('x','x','dia','Editou o dia: pacotes 1→2; despesas R$ 0,00→R$ 40,00; km 1→2')").run();
  const h = (await call('g2@x.com', 'GET', '/api/auditoria?limite=200')).j.itens.map((i) => i.resumo).join('|');
  assert.equal(h.includes('despesas'), false); assert.match(h, /pacotes 1 para 2.*km 1 para 2/);
});

await T('tabelas próprias: empresas, regras, vínculos e o dia em colunas (sem JSON)', async () => {
  const E = (await env.DB.prepare('SELECT id,nome,un,meta_ganho,meta_suc FROM empresas ORDER BY ordem').all()).results;
  assert.deepEqual(E.map((e) => e.id), ['ea', 'eb']); assert.equal(E[0].un, 4.5); assert.equal(E[0].meta_ganho, 5000); assert.equal(E[0].meta_suc, 98);
  const rg = (await env.DB.prepare("SELECT tipo,val,min,modo FROM empresa_regras WHERE empresa_id='ea'").all()).results; assert.equal(rg.length, 1); assert.equal(rg[0].val, 50); assert.equal(rg[0].modo, 'cond');
  assert.deepEqual((await env.DB.prepare('SELECT empresa_id FROM usuario_empresas WHERE usuario_id=?').bind(idJoao).all()).results.map((r) => r.empresa_id), ['ea']);
  const d = await env.DB.prepare("SELECT * FROM dias WHERE usuario_id=? AND data='2026-12-01'").bind(idJoao).first();
  assert.equal(d.ent, 80); assert.equal(d.fal, 2); assert.equal(d.ini, '08:00'); assert.equal(d.hr, 4.5); assert.ok(d.gan > 0);
  const r = (await env.DB.prepare("SELECT * FROM dia_rotas WHERE usuario_id=? AND data='2026-12-01'").bind(idJoao).all()).results;
  assert.equal(r.length, 1); assert.equal(r[0].emp_id, 'ea'); assert.equal(r[0].un, 4.5); assert.equal(r[0].ent, 80);
  const b = (await env.DB.prepare("SELECT * FROM dia_bonus WHERE usuario_id=? AND data='2026-12-01'").bind(idJoao).all()).results;
  assert.equal(b.length, 1); assert.equal(b[0].val, d.bon);
  // regravar o dia troca as linhas filhas (não duplica)
  await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-01`, dia('ea', 90));
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM dia_rotas WHERE usuario_id=? AND data='2026-12-01'").bind(idJoao).first()).c, 1);
  assert.equal((await env.DB.prepare("SELECT ent FROM dias WHERE usuario_id=? AND data='2026-12-01'").bind(idJoao).first()).ent, 90);
  // excluir o dia leva as rotas e bônus
  await call('joao@x.com', 'DELETE', `/api/dias/${idJoao}/2026-12-01`);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM dia_rotas WHERE usuario_id=? AND data='2026-12-01'").bind(idJoao).first()).c, 0);
  await call('joao@x.com', 'PUT', `/api/dias/${idJoao}/2026-12-01`, dia('ea', 80));
});
await T('banco antigo (JSON) é migrado sozinho para as tabelas novas, sem perder dados', async () => {
  const old = novoD1(new URL('./schema_legado.sql', import.meta.url).pathname), e2 = { ...env, DB: old };
  const c = { empresas: [{ id: 'ea', nome: 'Empresa A', un: 4.5, fx: 0, metaGanho: 5000, metaSuc: 98, regras: [{ nome: 'Meta 70', dia: -1, min: 70, tipo: 'fixo', val: 50, modo: 'cond' }, { dia: 6, min: 0, tipo: 'todos', val: 0.5, modo: 'acum', ini: '2026-12-01', fim: '2026-12-31' }] }, { id: 'eb', nome: 'Empresa B', un: 5, regras: [] }] };
  await old.prepare("INSERT INTO config (chave,valor) VALUES ('geral',?)").bind(JSON.stringify(c)).run();
  await old.prepare("INSERT INTO usuarios (id,email,nome,gestor,motorista,emps,ativo) VALUES ('ux','joao@x.com','João',0,1,?,1)").bind(JSON.stringify(['ea', 'fantasma'])).run();
  await old.prepare("INSERT INTO usuarios (id,email,nome,gestor,motorista,emps,ativo) VALUES ('uc','chefe@x.com','Chefe',1,0,'[]',1)").run();
  const dj = { rotas: [{ nome: 'R1', emp: 'ea', en: 'Empresa A', mot: 'ux', mn: 'João', un: 4.5, fx: 0, ent: 80, fal: 2, par: 40, km: 30, bex: 0, ini: '08:00', fim: '12:30', hr: 4.5 }, { nome: 'R2', emp: 'eb', en: 'Empresa B', mot: 'ux', mn: 'João', un: 5, ent: 20, fal: 0, ini: '', fim: '', hr: 1, bex: 5 }],
    ent: 100, fal: 2, par: 40, km: 30, hr: 5.5, ini: '08:00', fim: '12:30', bex: 5, obs: 'texto antigo', desp: [], dep: 0, un: 4.6, bon: 50, gan: 565, bonE: { ea: 50 }, bonL: [{ m: 'ux', e: 'ea', v: 50 }, { m: 'ux', e: 'eb', v: 0 }] };
  await old.prepare("INSERT INTO dias (usuario_id,data,json) VALUES ('ux','2026-12-02',?)").bind(JSON.stringify(dj)).run();
  const r = await handle(new Request('https://app.exemplo.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), e2);
  assert.equal(r.status, 200); const j = await r.json();
  assert.deepEqual(j.config.empresas.map((x) => x.id), ['ea', 'eb']);
  const ea = j.config.empresas[0]; assert.equal(ea.metaGanho, 5000); assert.equal(ea.regras.length, 2); assert.deepEqual(ea.regras[1], { nome: '', dia: 6, min: 0, tipo: 'todos', val: 0.5, modo: 'acum', ini: '2026-12-01', fim: '2026-12-31' });
  assert.deepEqual(j.usuarios.find((u) => u.id === 'ux').emps, ['ea'], 'vínculo inexistente é descartado');
  const d = j.dias[0].dia; assert.equal(j.dias.length, 1); assert.equal(d.ent, 100); assert.equal(d.gan, 565); assert.equal(d.rotas.length, 2); assert.equal(d.rotas[1].bex, 5); assert.equal(d.rotas[0].mot, 'ux');
  assert.deepEqual(d.bonL, dj.bonL); assert.deepEqual(d.bonE, { ea: 50, eb: 0 }); assert.equal(d.obs, '');
  const cols = async (t) => (await old.prepare(`PRAGMA table_info(${t})`).all()).results.map((x) => x.name);
  assert.equal((await cols('dias')).includes('json'), false); assert.equal((await cols('usuarios')).includes('emps'), false);
  assert.equal((await old.prepare('SELECT COUNT(*) c FROM dias_legado_json').first()).c, 1, 'cópia do JSON antigo preservada');
  // mesmas colunas que o schema.sql de um banco novo
  const novo = novoD1(new URL('../schema.sql', import.meta.url).pathname);
  for (const t of ['usuarios', 'empresas', 'empresa_regras', 'usuario_empresas', 'dias', 'dia_rotas', 'dia_bonus']) {
    const a = (await novo.prepare(`PRAGMA table_info(${t})`).all()).results.map((x) => x.name + ':' + x.type).sort();
    const b = (await old.prepare(`PRAGMA table_info(${t})`).all()).results.map((x) => x.name + ':' + x.type).sort();
    assert.deepEqual(b, a, t);
  }
  // segunda requisição: nada a migrar, tudo continua igual
  assert.equal((await (await handle(new Request('https://app.exemplo.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), { ...e2, DB: old })).json()).dias.length, 1);
  // a conta do servidor aceita o dia migrado (recalcula com as regras da tabela)
  const rc = await handle(new Request('https://app.exemplo.com/api/recalcular', { method: 'POST', headers: { 'x-app': '1', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), e2);
  assert.equal(rc.status, 200);
});
await T('banco já migrado com a coluna km em dias: a coluna é removida sozinha', async () => {
  const b = novoD1(new URL('../schema.sql', import.meta.url).pathname), e2 = { ...env, DB: b };
  await b.prepare('ALTER TABLE dias ADD COLUMN km REAL NOT NULL DEFAULT 0').run();
  const r = await handle(new Request('https://app.exemplo.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), e2);
  assert.equal(r.status, 200);
  assert.equal((await b.prepare('PRAGMA table_info(dias)').all()).results.some((c) => c.name === 'km'), false);
  assert.equal((await b.prepare('PRAGMA table_info(dia_rotas)').all()).results.some((c) => c.name === 'km'), true, 'km segue nas rotas');
});
await T('índice por empresa existe (migrations e esquema em runtime)', async () => {
  const ix = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_rotas_emp'").all()).results;
  assert.equal(ix.length, 1);
  const fs = await import('node:fs'); const mig = fs.readdirSync(new URL('../migrations/', import.meta.url)).sort();
  assert.deepEqual(mig, ['0001_esquema_base.sql', '0002_indice_rotas_empresa.sql', '0003_meta_e_limites.sql', '0004_meta_pessoal_e_pagamentos.sql', '0005_gatilhos_limites_idempotente.sql', '0006_conferencias.sql', '0007_aparelhos.sql', '0008_alertas.sql', '0009_recados.sql', '0010_dias_pagamento.sql', '0011_regra_pagamento.sql']);
});
await T('limite de escritas: 121ª em 1 min → 429 com retry-after; leitura não conta', async () => {
  let ultimo;
  for (let i = 0; i < 121; i++) ultimo = await handle(new Request('https://app.exemplo.com/api/pedidos', { method: 'POST', headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir('chefe@x.com') }, body: '{}' }), env);
  assert.equal(ultimo.status, 429); assert.equal(ultimo.headers.get('retry-after'), '30');
  assert.equal((await call('chefe@x.com', 'GET', '/api/boot')).s, 200, 'leitura segue livre');
  _limpaLimite();
});

/* ===================== endurecimento: JWKS, tetos, config, restauração, liberações, esquema ===================== */
const G2 = 'g2@x.com';
const tokenCom = (cab, extra = {}) => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b(cab)}.${b({ iss: `https://${TEAM}`, aud: [AUD], email: 'g2@x.com', exp: Math.floor(Date.now() / 1000) + 600, ...extra })}.AAAA`;
};
const comToken = async (t, e = env) => (await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': t } }), e)).status;
await T('JWKS: cabeçalho malformado é recusado sem buscar chaves', async () => {
  const antes = jwksHits;
  for (const cab of [{ alg: 'RS256' }, { alg: 'RS256', kid: 'a b' }, { alg: 'RS256', kid: 'x'.repeat(200) }, { alg: 'RS256', kid: 7 }, { alg: 'none', kid: 'k1' }, { alg: 'HS256', kid: 'k1' }])
    assert.equal(await comToken(tokenCom(cab)), 401, JSON.stringify(cab));
  assert.equal(await comToken('a.b'), 401); assert.equal(await comToken('###.###.###'), 401); assert.equal(await comToken('x'.repeat(5000)), 401);
  assert.equal(jwksHits, antes, 'nenhuma busca de chaves');
});
await T('JWKS: kid desconhecido tem cache negativo (~60 s) e a busca forçada é limitada', async () => {
  const real = Date.now; let delta = 0; Date.now = () => real() + delta;
  try {
    const antes = jwksHits, t = () => tokenCom({ alg: 'RS256', kid: 'kid-novo' });
    assert.equal(await comToken(t()), 401); assert.ok(jwksHits - antes <= 1, 'no máximo 1 busca');
    const depois1 = jwksHits;
    for (let i = 0; i < 5; i++) assert.equal(await comToken(t()), 401);
    for (let i = 0; i < 5; i++) assert.equal(await comToken(tokenCom({ alg: 'RS256', kid: 'inventado-' + i })), 401);
    assert.equal(jwksHits, depois1, 'kid repetido e kids inventados em seguida não geram buscas');
    delta = 61e3; // cache negativo vencido: uma nova busca é permitida
    assert.equal(await comToken(t()), 401); assert.equal(jwksHits, depois1 + 1);
    assert.equal(await comToken(t()), 401); assert.equal(jwksHits, depois1 + 1);
  } finally { Date.now = real; }
});
await T('JWKS: busca lenta estoura em 3 s (não prende a requisição)', async () => {
  const f = globalThis.fetch;
  globalThis.fetch = (u, o) => String(u).includes('lento.cloudflareaccess.com') ? new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(new Error('abort')))) : f(u, o);
  try {
    const t0 = performance.now();
    assert.equal(await comToken(em.emitir('g2@x.com'), { ...env, TEAM_DOMAIN: 'lento.cloudflareaccess.com' }), 503); // lentidão das chaves não é token inválido
    const ms = performance.now() - t0; assert.ok(ms >= 2900 && ms < 6000, 'demorou ' + ms);
  } finally { globalThis.fetch = f; }
});

await T('tetos de plausibilidade no dia: mensagem clara, nada é gravado', async () => {
  await env.DB.prepare('DELETE FROM fechamentos').run();
  const p = `/api/dias/${idMaria}/2026-12-15`, g = (r) => call(G2, 'PUT', p, { rotas: [{ emp: 'eb', ent: 10, fal: 0, ...r }] });
  for (const [r, campo] of [[{ ent: 5001 }, 'ent'], [{ fal: 5001 }, 'fal'], [{ un: 1001 }, 'un'], [{ un: -1 }, 'un'], [{ fx: 1001 }, 'fx'], [{ bex: 50001 }, 'bex'], [{ km: 2001 }, 'km'], [{ ent: 10, fal: 0, par: 11 }, 'par']]) {
    const x = await g(r); assert.equal(x.s, 400, JSON.stringify(r)); assert.equal(x.j.erro, 'valor_implausivel'); assert.equal(x.j.campo, campo);
    assert.match(x.j.msg, /Rota A/); assert.ok(x.j.msg.length > 15);
  }
  assert.match((await g({ par: 11 })).j.msg, /paradas.*pacotes/);
  assert.equal((await call(G2, 'GET', '/api/dias?de=2026-12-15&ate=2026-12-15')).j.dias.filter((d) => d.mot === idMaria).length, 0);
  assert.equal((await call('maria@x.com', 'PUT', p, { rotas: [{ emp: 'eb', ent: 6000, fal: 0 }] })).j.erro, 'valor_implausivel', 'motorista também');
  assert.equal((await g({ ent: 5000, fal: 5000, un: 1000, fx: 1000, par: 5000, bex: -50000 })).s, 200, 'exatamente no teto passa');
  await call(G2, 'DELETE', p);
  assert.equal((await call(G2, 'PUT', p, { rotas: [{ emp: 'eb', ent: -4, fal: 0 }] })).j.dia.ent, 0, 'negativo do dia segue virando 0');
  await call(G2, 'DELETE', p);
});
await T('tetos na config: sem negativos, valores realistas; config anterior preservada', async () => {
  const ruim = (f) => ({ empresas: [{ id: 'ea', nome: 'A', un: 4.5, metaGanho: 5000, metaSuc: 98, regras: [], ...f }, cfg.empresas[1]] });
  for (const [f, campo] of [[{ un: -1 }, 'un'], [{ un: 1001 }, 'un'], [{ fx: -5 }, 'fx'], [{ fx: 1001 }, 'fx'], [{ metaGanho: -1 }, 'metaGanho'], [{ metaSuc: 101 }, 'metaSuc'],
    [{ regras: [{ tipo: 'fixo', val: -3, min: 10 }] }, 'regras.val'], [{ regras: [{ tipo: 'todos', val: 5000, min: 0 }] }, 'regras.val'], [{ regras: [{ tipo: 'fixo', val: 1, min: -2 }] }, 'regras.min']]) {
    const r = await call(G2, 'PUT', '/api/config', ruim(f)); assert.equal(r.s, 400, JSON.stringify(f)); assert.equal(r.j.erro, 'valor_implausivel'); assert.equal(r.j.campo, campo); assert.match(r.j.msg, /^A: /);
  }
  const c = (await call(G2, 'GET', '/api/boot')).j.config; assert.equal(c.empresas.length, 2); assert.equal(c.empresas[0].un, 4.5);
});
await T('config com If-Match: 409 em conflito; sem o cabeçalho segue como antes', async () => {
  const put = (body, im) => call(G2, 'PUT', '/api/config', body, im == null ? {} : { 'if-match': im });
  const b = (await call(G2, 'GET', '/api/boot')).j; assert.ok(b.cv, 'boot traz a versão da config'); assert.equal((await call('maria@x.com', 'GET', '/api/boot')).j.cv, b.cv);
  const c1 = JSON.parse(JSON.stringify(cfg)); c1.empresas[1].un = 5.25;
  let r = await put(c1, b.cv); assert.equal(r.s, 200); assert.ok(r.j.v && r.j.v !== b.cv); assert.equal((await call(G2, 'GET', '/api/boot')).j.cv, r.j.v);
  const c2 = JSON.parse(JSON.stringify(cfg)); c2.empresas[1].un = 6;
  r = await put(c2, b.cv); assert.equal(r.s, 409); assert.equal(r.j.erro, 'conflito_config'); assert.equal(r.j.atual.empresas[1].un, 5.25); assert.ok(r.j.v);
  assert.equal((await call(G2, 'GET', '/api/boot')).j.config.empresas[1].un, 5.25, 'não sobrescreveu');
  r = await put(c2, '"' + (await call(G2, 'GET', '/api/boot')).j.cv + '"'); assert.equal(r.s, 200, 'ETag entre aspas também vale');
  assert.equal((await put(c1)).s, 200, 'sem If-Match grava (cliente antigo)');
  assert.equal((await put(cfg, '*')).s, 200); assert.equal((await call(G2, 'GET', '/api/boot')).j.config.empresas[1].un, 5);
  assert.ok((await call(G2, 'GET', '/api/auditoria?limite=50')).j.itens.some((i) => i.acao === 'config'));
});
await T('arredondamento: ganho e bônus gravados com 2 casas', async () => {
  const p = `/api/dias/${idMaria}/2026-12-16`;
  const r = await call(G2, 'PUT', p, { rotas: [{ emp: 'eb', un: 2.333, ent: 7, fal: 0 }] }); assert.equal(r.s, 200);
  assert.equal(r.j.dia.gan, 16.33); assert.equal(r.j.dia.rotas[0].un, 2.333, 'o preço da rota não é mexido');
  assert.equal(r.j.dia.gan, Math.round(r.j.dia.gan * 100) / 100); assert.equal((await env.DB.prepare("SELECT gan FROM dias WHERE usuario_id=? AND data='2026-12-16'").bind(idMaria).first()).gan, 16.33);
  await call(G2, 'DELETE', p);
});

await T('restauração v3: mês fechado ignorado e listado; dia reprocessado; antes auditado; empresas e vínculos ficam', async () => {
  const dm = (d, ent) => call(G2, 'PUT', `/api/dias/${idMaria}/${d}`, { rotas: [{ emp: 'eb', un: 5, ent, fal: 1, ini: '08:00', fim: '10:00' }] });
  assert.equal((await dm('2026-11-10', 10)).s, 200); assert.equal((await dm('2026-12-10', 20)).s, 200);
  const bk = (await call(G2, 'GET', '/api/backup')).j;
  const no = bk.dias.find((d) => d.email === 'maria@x.com' && d.data === '2026-11-10'), de = bk.dias.find((d) => d.email === 'maria@x.com' && d.data === '2026-12-10');
  assert.ok(no && de);
  assert.equal((await call(G2, 'PUT', '/api/fechamento/2026-11', { fechado: true })).s, 200);
  no.dia.rotas[0].ent = 99; de.dia.rotas[0].ent = 40; de.dia.gan = 99999; de.dia.bon = 12345; // gan/bon forjados no arquivo
  const mal = { email: 'maria@x.com', data: '2026-12-11', dia: { rotas: [{ emp: 'eb', ent: 6000, fal: 0 }] } };
  const vazio = { email: 'maria@x.com', data: '2026-12-12', dia: { rotas: [] } };
  bk.dias.push(mal, vazio, { email: 'ninguem@x.com', data: '2026-12-10', dia: de.dia });
  bk.config = { empresas: [{ ...bk.config.empresas[0], un: 4.75 }] }; // só a empresa A, com preço novo
  const r = await call(G2, 'POST', '/api/backup', bk); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.deepEqual(r.j.meses_fechados, ['2026-11']); assert.ok(r.j.dias_fechados >= 1);
  assert.equal(r.j.invalidos.length, 1); assert.equal(r.j.invalidos[0].data, '2026-12-11'); assert.match(r.j.invalidos[0].msg, /pacotes/); assert.ok(r.j.ignorados >= 3);
  assert.deepEqual(r.j.conflitos, []); assert.ok(r.j.gravados >= 1);
  const lido = async (d) => (await call(G2, 'GET', `/api/dias?de=${d}&ate=${d}`)).j.dias.find((x) => x.mot === idMaria).dia;
  assert.equal((await lido('2026-11-10')).ent, 10, 'mês fechado intacto'); assert.equal((await lido('2026-12-10')).ent, 40);
  assert.equal((await lido('2026-12-10')).gan, 40 * 5, 'ganho refeito pelo servidor (não o do arquivo)'); assert.equal((await lido('2026-12-10')).bon, 0);
  const aud = (await call(G2, 'GET', `/api/auditoria?mot=${idMaria}&data=2026-12-10&limite=50`)).j.itens.find((i) => i.acao === 'backup'); assert.ok(aud && /Restaurou do backup/.test(aud.resumo));
  const antes = JSON.parse((await env.DB.prepare("SELECT antes FROM auditoria WHERE acao='backup' AND alvo_id=? AND data='2026-12-10' ORDER BY id DESC").bind(idMaria).first()).antes); assert.equal(antes.ent, 20, "'antes' guardado");
  // empresas e vínculos que não estão no arquivo continuam
  const b2 = (await call(G2, 'GET', '/api/boot')).j;
  assert.deepEqual(b2.config.empresas.map((e) => e.id), ['ea', 'eb']); assert.equal(b2.config.empresas[0].un, 4.75, 'a do arquivo foi atualizada');
  assert.deepEqual(b2.usuarios.find((u) => u.id === idMaria).emps, ['eb']);
  assert.ok(b2.cv, 'versão da config avançou');
  // mesmo arquivo de novo: nada a regravar
  const r2 = await call(G2, 'POST', '/api/backup', bk); assert.equal(r2.j.inalterados >= 1, true); assert.equal(r2.j.gravados, 0);
  // volta ao normal
  await call(G2, 'PUT', '/api/config', cfg); await call(G2, 'PUT', '/api/fechamento/2026-11', { fechado: false });
  await call(G2, 'DELETE', `/api/dias/${idMaria}/2026-11-10`); await call(G2, 'DELETE', `/api/dias/${idMaria}/2026-12-10`);
});
await T('restauração: dia alterado por outra pessoa durante o processo não é sobrescrito (guarda de versão)', async () => {
  await call(G2, 'PUT', `/api/dias/${idMaria}/2026-12-13`, { rotas: [{ emp: 'eb', ent: 11, fal: 0 }] });
  await call(G2, 'PUT', `/api/dias/${idMaria}/2026-12-14`, { rotas: [{ emp: 'eb', ent: 12, fal: 0 }] });
  const bk = (await call(G2, 'GET', '/api/backup')).j;
  for (const d of bk.dias) if (d.email === 'maria@x.com' && ['2026-12-13', '2026-12-14'].includes(d.data)) d.dia.rotas[0].ent = 77;
  // alguém grava o dia 13 depois que a restauração o leu e antes dela gravar
  let disparou = false;
  const DB2 = { prepare: (q) => env.DB.prepare(q), _db: env.DB._db, batch: async (l) => {
    if (!disparou) { disparou = true; env.DB._db.prepare("UPDATE dias SET atualizado='2099-01-01 00:00:00.000', ent=500 WHERE usuario_id=? AND data='2026-12-13'").run(idMaria); }
    return env.DB.batch(l);
  } };
  const r = await handle(new Request('https://app.exemplo.com/api/backup', { method: 'POST', headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir(G2) }, body: JSON.stringify(bk) }), { ...env, DB: DB2 });
  const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j));
  assert.deepEqual(j.conflitos, [{ mot: idMaria, data: '2026-12-13' }]);
  const g = async (d) => (await env.DB.prepare('SELECT ent FROM dias WHERE usuario_id=? AND data=?').bind(idMaria, d).first()).ent;
  assert.equal(await g('2026-12-13'), 500, 'o dia mexido por outra pessoa ficou como estava'); assert.equal(await g('2026-12-14'), 77, 'o outro dia do lote foi restaurado');
  for (const d of ['2026-12-13', '2026-12-14']) await call(G2, 'DELETE', `/api/dias/${idMaria}/${d}`);
});
await T('recalcular: por mês, com guarda de versão por dia (conflito não sobrescreve) e sem tocar em mês fechado', async () => {
  const dm = (d, ent) => call(G2, 'PUT', `/api/dias/${idMaria}/${d}`, { rotas: [{ emp: 'eb', ent, fal: 0 }] });
  await dm('2026-10-05', 10); await dm('2026-10-06', 10); await dm('2026-12-05', 10);
  const c2 = JSON.parse(JSON.stringify(cfg)); c2.empresas[1].regras = [{ dia: -1, min: 5, tipo: 'fixo', val: 30, modo: 'cond' }];
  assert.equal((await call(G2, 'PUT', '/api/config', c2)).s, 200);
  assert.equal((await call(G2, 'PUT', '/api/fechamento/2026-10', { fechado: true })).s, 200);
  let disparou = false;
  const DB2 = { prepare: (q) => env.DB.prepare(q), _db: env.DB._db, batch: async (l) => {
    if (!disparou) { disparou = true; env.DB._db.prepare("UPDATE dias SET atualizado='2099-01-01 00:00:00.000' WHERE usuario_id=? AND data='2026-12-05'").run(idMaria); }
    return env.DB.batch(l);
  } };
  const r = await (await handle(new Request('https://app.exemplo.com/api/recalcular', { method: 'POST', headers: { 'x-app': '1', 'cf-access-jwt-assertion': em.emitir(G2) } }), { ...env, DB: DB2 })).json();
  assert.ok(r.preservados >= 2, 'mês fechado preservado'); assert.equal(r.conflitos, 1); assert.equal(r.alterados >= 0, true);
  const g = async (d) => (await env.DB.prepare('SELECT bon FROM dias WHERE usuario_id=? AND data=?').bind(idMaria, d).first()).bon;
  assert.equal(await g('2026-10-05'), 0, 'mês fechado não mudou'); assert.equal(await g('2026-12-05'), 0, 'conflito: dia ficou como estava');
  const r2 = await call(G2, 'POST', '/api/recalcular'); assert.equal(r2.j.conflitos, 0); assert.equal(await g('2026-12-05'), 30, 'sem concorrência, o dia é recalculado');
  await call(G2, 'PUT', '/api/config', cfg); await call(G2, 'PUT', '/api/fechamento/2026-10', { fechado: false }); await call(G2, 'POST', '/api/recalcular');
  for (const d of ['2026-10-05', '2026-10-06', '2026-12-05']) await call(G2, 'DELETE', `/api/dias/${idMaria}/${d}`);
});

await T('POST /liberacoes é idempotente: reenvio não duplica; pedido pendente é resolvido uma vez', async () => {
  const n = async () => (await env.DB.prepare("SELECT COUNT(*) c FROM liberacoes WHERE mot_id=? AND escopo='dia' AND ini='2026-11-20'").bind(idMaria).first()).c;
  const na = async () => (await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE acao='liberar' AND data='2026-11-20'").first()).c;
  const a = await call(G2, 'POST', '/api/liberacoes', { mot: idMaria, escopo: 'dia', data: '2026-11-20' }); assert.equal(a.s, 200); assert.equal(a.j.repetido, undefined);
  const b = await call(G2, 'POST', '/api/liberacoes', { mot: idMaria, escopo: 'dia', data: '2026-11-20' }); assert.equal(b.s, 200); assert.equal(b.j.id, a.j.id); assert.equal(b.j.repetido, true);
  assert.equal(await n(), 1); assert.equal(await na(), 1, 'sem auditoria duplicada');
  // outro escopo/período é outra liberação
  assert.notEqual((await call(G2, 'POST', '/api/liberacoes', { mot: idMaria, escopo: 'semana', data: '2026-11-20' })).j.id, a.j.id);
  // pedido aberto num dia coberto: o reenvio ainda o resolve
  await env.DB.prepare("INSERT INTO pedidos_liberacao (id,mot_id,data,motivo,status) VALUES ('pp1',?,'2026-11-20','x','aberto')").bind(idMaria).run();
  const c = await call(G2, 'POST', '/api/liberacoes', { mot: idMaria, escopo: 'dia', data: '2026-11-20' }); assert.equal(c.j.id, a.j.id);
  assert.equal((await env.DB.prepare("SELECT status FROM pedidos_liberacao WHERE id='pp1'").first()).status, 'liberado'); assert.equal(await n(), 1);
  // vencida: pode liberar de novo
  await env.DB.prepare("UPDATE liberacoes SET expira=datetime('now','-1 day')").run();
  assert.notEqual((await call(G2, 'POST', '/api/liberacoes', { mot: idMaria, escopo: 'dia', data: '2026-11-20' })).j.id, a.j.id);
  await env.DB.prepare('DELETE FROM liberacoes').run();
});
await T('pedido de liberação duplicado (corrida no UNIQUE) devolve o pedido existente', async () => {
  await env.DB.prepare("UPDATE usuarios SET motorista=1 WHERE id=?").bind(idMaria).run();
  const antesDia = '2026-11-18';
  const r1 = await call('maria@x.com', 'POST', '/api/pedidos', { data: antesDia, motivo: 'esqueci' }); assert.equal(r1.s, 200);
  // o SELECT de "já tem" não enxerga o pedido (outro envio ainda não gravado): o índice único decide
  const DB2 = { _db: env.DB._db, batch: (l) => env.DB.batch(l), prepare: (q) => /FROM pedidos_liberacao WHERE mot_id=\? AND data=\? AND status='aberto'$/.test(q) && !DB2.lido ? (DB2.lido = true, { bind: () => ({ first: async () => null }) }) : env.DB.prepare(q) };
  const r = await (await handle(new Request('https://app.exemplo.com/api/pedidos', { method: 'POST', headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir('maria@x.com') }, body: JSON.stringify({ data: antesDia, motivo: 'esqueci' }) }), { ...env, DB: DB2 })).json();
  assert.equal(r.ok, true); assert.equal(r.repetido, true); assert.equal(r.id, r1.j.id);
  await env.DB.prepare("DELETE FROM pedidos_liberacao").run();
});
await T('admin: e-mail duplicado em corrida vira 409 e não deixa auditoria; auditoria no mesmo lote', async () => {
  const semPre = (e) => ({ ...e, DB: { _db: env.DB._db, batch: (l) => env.DB.batch(l), prepare: (q) => /SELECT 1 x FROM usuarios WHERE email=\?/.test(q) ? { bind: () => ({ first: async () => null }) } : env.DB.prepare(q) } });
  const chama = async (method, path, body) => { const r = await handle(new Request('https://app.exemplo.com' + path, { method, headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir(G2) }, body: JSON.stringify(body) }), semPre(env)); return { s: r.status, j: await r.json() }; };
  const naud = async () => (await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE acao='usuario'").first()).c;
  const a0 = await naud();
  let r = await chama('POST', '/api/usuarios', { email: 'maria@x.com', nome: 'Outra', motorista: true, emps: ['ea'] }); assert.equal(r.s, 409); assert.equal(r.j.erro, 'email_ja_cadastrado');
  const idJ = (await env.DB.prepare("SELECT id FROM usuarios WHERE email='joao@x.com'").first()).id;
  r = await chama('PUT', '/api/usuarios/' + idJ, { email: 'maria@x.com', nome: 'João', gestor: true, motorista: true, emps: ['ea'] }); assert.equal(r.s, 409);
  assert.equal(await naud(), a0, 'nenhuma auditoria sobrou');
  assert.equal((await env.DB.prepare("SELECT email FROM usuarios WHERE id=?").bind(idJ).first()).email, 'joao@x.com');
  // caminho normal: usuário e auditoria entram juntos
  r = await call(G2, 'POST', '/api/usuarios', { email: 'novo@x.com', nome: 'Novo', motorista: true, emps: ['ea'] }); assert.equal(r.s, 200); assert.equal(await naud(), a0 + 1);
  assert.equal((await call(G2, 'DELETE', '/api/usuarios/' + r.j.id)).s, 200); assert.equal(await naud(), a0 + 2);
});
await T('retenção da auditoria: uma só regra, 730 dias, na manutenção (gravar não apaga nada)', async () => {
  await env.DB.prepare("INSERT INTO auditoria (em,acao,resumo) VALUES (datetime('now','-800 day'),'teste','velha'),(datetime('now','-600 day'),'teste','meio'),(datetime('now','-1 day'),'teste','nova')").run();
  for (let i = 0; i < 60; i++) await call(G2, 'PUT', '/api/config', cfg); // antes, 2% das gravações podiam apagar auditoria
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE resumo='velha'").first()).c, 1, 'gravação não apaga');
  _limpaLimite(); await _manutencao(env);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE resumo='velha'").first()).c, 0);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE resumo IN ('meio','nova')").first()).c, 2, '600 dias fica (730)');
});
await T('esquema: versão já aplicada não roda DDL por requisição; versão antiga reaplica', async () => {
  assert.equal((await env.DB.prepare("SELECT valor FROM meta WHERE chave='esquema'").first()).valor, '10');
  const sqls = []; const novoWrap = () => ({ _db: env.DB._db, batch: (l) => env.DB.batch(l), prepare: (q) => (sqls.push(q), env.DB.prepare(q)) });
  const r = await handle(new Request('https://app.exemplo.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir(G2) } }), { ...env, DB: novoWrap() });
  assert.equal(r.status, 200); assert.equal(sqls.filter((q) => /^\s*(CREATE|DROP|ALTER|PRAGMA)/i.test(q)).length, 0, 'nenhum DDL/PRAGMA');
  await env.DB.prepare("UPDATE meta SET valor='1' WHERE chave='esquema'").run(); sqls.length = 0;
  await handle(new Request('https://app.exemplo.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir(G2) } }), { ...env, DB: novoWrap() });
  assert.ok(sqls.some((q) => /CREATE TABLE IF NOT EXISTS/i.test(q)), 'refez o esquema');
  assert.equal((await env.DB.prepare("SELECT valor FROM meta WHERE chave='esquema'").first()).valor, '10');
});
await T('migração 0003: CHECKs seguros (gatilhos) recusam negativos e deixam dados antigos em paz', async () => {
  const fs = await import('node:fs'), d = novoD1(new URL('../schema.sql', import.meta.url).pathname);
  semGatilhos(d); // banco "antigo": ainda sem os gatilhos
  d._db.exec("INSERT INTO usuarios (id,email) VALUES ('u','u@x.com'); INSERT INTO dias (usuario_id,data,ent) VALUES ('u','2026-01-01',-5); INSERT INTO empresas (id,nome) VALUES ('e','E');"); // dado antigo ruim
  const sql = fs.readFileSync(new URL('../migrations/0003_meta_e_limites.sql', import.meta.url), 'utf8');
  d._db.exec(sql); d._db.exec(sql); // idempotente
  assert.equal(d._db.prepare('SELECT ent FROM dias').get().ent, -5, 'dado antigo intacto');
  for (const q of ["INSERT INTO dias (usuario_id,data,ent) VALUES ('u','2026-01-02',-1)", "UPDATE dias SET fal=-1 WHERE data='2026-01-01'", "INSERT INTO empresas (id,nome,un) VALUES ('f','F',-1)",
    "INSERT INTO empresas (id,nome,meta_suc) VALUES ('g','G',101)", "UPDATE empresas SET fx=-2 WHERE id='e'"]) assert.throws(() => d._db.exec(q), /valor|fora do limite/, q);
  d._db.exec("INSERT INTO dias (usuario_id,data,ent,fal) VALUES ('u','2026-01-03',5,1); INSERT INTO dia_rotas (usuario_id,data,ord,ent,bex) VALUES ('u','2026-01-03',0,5,-3)");
  assert.throws(() => d._db.exec("INSERT INTO dia_rotas (usuario_id,data,ord,km) VALUES ('u','2026-01-03',1,-1)"), /negativo/);
});

/* ===================== meta pessoal e pagamentos por quinzena ===================== */
let idP1, idP2;
await T('meta/pagamentos: usuários de teste', async () => {
  let r = await call('joao@x.com', 'POST', '/api/usuarios', { email: 'pag1@x.com', nome: 'Pag Um', motorista: true, emps: ['ea'] }); assert.equal(r.s, 200, JSON.stringify(r.j)); idP1 = r.j.id;
  r = await call('joao@x.com', 'POST', '/api/usuarios', { email: 'pag2@x.com', nome: 'Pag Dois', motorista: true, emps: ['ea'] }); assert.equal(r.s, 200); idP2 = r.j.id;
});
await T('meta pessoal: boot vem null; PUT grava, devolve e é só do próprio usuário', async () => {
  assert.equal((await call('pag1@x.com', 'GET', '/api/boot')).j.metaPessoal, null);
  let r = await call('pag1@x.com', 'PUT', '/api/meta-pessoal', { mes: 4500.555, pt: 'mes', pv: 1200.4 });
  assert.equal(r.s, 200); assert.deepEqual({ mes: r.j.mes, pt: r.j.pt, pv: r.j.pv }, { mes: 4500.56, pt: 'mes', pv: 1200 });
  assert.deepEqual((await call('pag1@x.com', 'GET', '/api/boot')).j.metaPessoal, { mes: 4500.56, pt: 'mes', pv: 1200 });
  assert.equal((await call('pag2@x.com', 'GET', '/api/boot')).j.metaPessoal, null, 'outro motorista não vê');
  assert.equal((await call('joao@x.com', 'GET', '/api/boot')).j.metaPessoal, null, 'gestor vê só a própria');
  r = await call('pag1@x.com', 'PUT', '/api/meta-pessoal', { mes: 3000, pt: 'sem', pv: 0 }); assert.equal(r.s, 200); // idempotente / sobrescreve
  assert.equal((await call('pag1@x.com', 'GET', '/api/boot')).j.metaPessoal.mes, 3000);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM metas_pessoais WHERE usuario_id=?').bind(idP1).first()).c, 1);
  r = await call('joao@x.com', 'PUT', '/api/meta-pessoal', { mes: 8000, pt: 'sem', pv: 500 }); assert.equal(r.s, 200, 'gestor também tem a sua');
  assert.deepEqual((await call('joao@x.com', 'GET', '/api/boot')).j.metaPessoal, { mes: 8000, pt: 'sem', pv: 500 });
});
await T('meta pessoal: validações', async () => {
  const p = (b) => call('pag1@x.com', 'PUT', '/api/meta-pessoal', b);
  assert.equal((await p({ mes: -1, pt: 'sem', pv: 0 })).j.erro, 'valor_implausivel');
  assert.equal((await p({ mes: 1e6 + 1, pt: 'sem', pv: 0 })).j.campo, 'mes');
  assert.equal((await p({ mes: 1, pt: 'sem', pv: 100001 })).j.campo, 'pv');
  assert.equal((await p({ mes: 1, pt: 'sem', pv: -1 })).s, 400);
  assert.equal((await p({ mes: 1, pt: 'ano', pv: 1 })).j.erro, 'periodo_invalido');
  assert.equal((await p({ mes: 'abc', pt: 'sem', pv: 1 })).j.erro, 'meta_invalida');
  assert.equal((await p({ mes: 1e6, pt: 'mes', pv: 100000 })).s, 200, 'limites inclusos');
  assert.equal((await p({})).s, 200, 'vazio = zeros'); assert.deepEqual((await call('pag1@x.com', 'GET', '/api/boot')).j.metaPessoal, { mes: 0, pt: 'sem', pv: 0 });
  assert.equal((await call('pag1@x.com', 'PUT', '/api/meta-pessoal', { mes: 1 }, { 'x-app': '0' })).j.erro, 'csrf');
  assert.equal((await call(null, 'PUT', '/api/meta-pessoal', { mes: 1 })).s, 401);
});
await T('pagamentos: só gestor grava; motorista recebe 403 so_gestor', async () => {
  assert.equal((await call('pag1@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: true })).j.erro, 'so_gestor');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM pagamentos').first()).c, 0);
});
await T('pagamentos: validações', async () => {
  const p = (b) => call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: true, ...b });
  assert.equal((await p({ mes: '2026-13' })).j.erro, 'mes_invalido');
  assert.equal((await p({ mes: 'nov' })).j.erro, 'mes_invalido');
  assert.equal((await p({ q: 3 })).j.erro, 'quinzena_invalida');
  assert.equal((await p({ q: '1' })).j.erro, 'quinzena_invalida');
  assert.equal((await p({ pago: 'sim' })).j.erro, 'pago_invalido');
  assert.equal((await p({ mes: '2027-01' })).j.erro, 'mes_futuro');
  assert.equal((await p({ mot: 'fantasma' })).j.erro, 'motorista_inexistente');
  assert.equal((await p({ mot: (await call('joao@x.com', 'POST', '/api/usuarios', { email: 'g2@x.com', nome: 'G2', gestor: true })).j.id })).j.erro, 'motorista_inexistente', 'gestor puro não é motorista');
  assert.equal((await p({ valor: -1 })).j.erro, 'valor_implausivel');
  assert.equal((await p({ valor: 1e6 + 1 })).j.campo, 'valor');
  assert.equal((await p({ valor: 'x' })).j.erro, 'valor_invalido');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM pagamentos').first()).c, 0, 'nada gravado');
});
await T('pagamentos: marcar, valor, idempotência, desfazer e auditoria', async () => {
  const aud = async () => (await env.DB.prepare("SELECT * FROM auditoria WHERE acao='pagamento' ORDER BY id").all()).results;
  let r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: true });
  assert.equal(r.s, 200); assert.equal(r.j.pagamentos.length, 1);
  const x = r.j.pagamentos[0]; assert.deepEqual([x.mot, x.mes, x.q, x.valor], [idP1, '2026-11', 1, null]); assert.ok(x.em); assert.ok(x.por);
  assert.equal((await aud()).length, 1);
  r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: true }); // repetir
  assert.equal(r.s, 200); assert.equal(r.j.pagamentos.length, 1); assert.equal((await aud()).length, 1, 'repetição não audita');
  r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: true, valor: 1234.567 });
  assert.equal(r.j.pagamentos[0].valor, 1234.57); assert.equal((await aud()).length, 2);
  r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: true }); // sem valor: mantém
  assert.equal(r.j.pagamentos[0].valor, 1234.57); assert.equal((await aud()).length, 2);
  r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 2, pago: true, valor: 0 });
  assert.equal(r.j.pagamentos.length, 2); assert.deepEqual(r.j.pagamentos.map((p) => p.q), [1, 2]); assert.equal(r.j.pagamentos[1].valor, 0);
  await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-10', q: 2, pago: true });
  r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 2, pago: false });
  assert.deepEqual(r.j.pagamentos.map((p) => p.q), [1], 'lista só daquele mot+mês'); assert.equal(r.j.pagamentos.every((p) => p.mes === '2026-11'), true);
  const n0 = (await aud()).length;
  r = await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 2, pago: false }); // desfazer de novo: no-op
  assert.equal(r.s, 200); assert.equal((await aud()).length, n0);
  const a = await aud(), ult = a[a.length - 1]; assert.equal(ult.alvo_id, idP1); assert.match(ult.resumo, /Desfez/); assert.ok(JSON.parse(ult.antes)); assert.equal(ult.depois, null);
  assert.deepEqual(JSON.parse(a[1].antes).valor, null); assert.equal(JSON.parse(a[1].depois).valor, 1234.57);
  assert.equal((await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-12', q: 1, pago: true })).s, 200, 'mês atual vale');
});
await T('pagamentos: boot do gestor (7 meses) e do motorista (só os seus)', async () => {
  await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP2, mes: '2026-11', q: 2, pago: true, valor: 500 });
  await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP2, mes: '2026-06', q: 1, pago: true });
  await env.DB.prepare("INSERT INTO pagamentos (usuario_id,mes,q) VALUES (?,?,1)").bind(idP2, '2026-05').run(); // 7 meses atrás: fora
  const g = (await call('joao@x.com', 'GET', '/api/boot')).j.pagamentos;
  assert.ok(g.some((p) => p.mot === idP1) && g.some((p) => p.mot === idP2));
  assert.ok(g.some((p) => p.mes === '2026-06'), 'junho (6 meses antes de dezembro) entra'); assert.ok(!g.some((p) => p.mes === '2026-05'), 'maio fica de fora');
  assert.deepEqual(Object.keys(g[0]).sort(), ['em', 'mes', 'mot', 'por', 'q', 'valor']);
  const m1 = (await call('pag1@x.com', 'GET', '/api/boot')).j.pagamentos; assert.ok(m1.length >= 2); assert.ok(m1.every((p) => p.mot === idP1));
  const m2 = (await call('pag2@x.com', 'GET', '/api/boot')).j.pagamentos; assert.ok(m2.every((p) => p.mot === idP2));
  await env.DB.prepare('DELETE FROM pagamentos WHERE mes=?').bind('2026-05').run();
});
await T('pagamentos: backup v3 exporta e restaura com upsert sem apagar ausentes', async () => {
  const bk = (await call('joao@x.com', 'GET', '/api/backup')).j;
  assert.ok(Array.isArray(bk.pagamentos) && bk.pagamentos.length >= 4);
  const e = bk.pagamentos.find((p) => p.email === 'pag2@x.com' && p.mes === '2026-11'); assert.equal(e.valor, 500); assert.equal(e.por, 'joao@x.com'); assert.equal(e.q, 2);
  // altera um, apaga outro, e restaura: o alterado volta, o apagado volta, um novo (fora do arquivo) fica
  await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP2, mes: '2026-11', q: 2, pago: true, valor: 1 });
  await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP1, mes: '2026-11', q: 1, pago: false });
  await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: idP2, mes: '2026-12', q: 1, pago: true, valor: 77 }); // não está no arquivo
  const r = await call('joao@x.com', 'POST', '/api/backup', { ...bk, pagamentos: [...bk.pagamentos, { email: 'ninguem@x.com', mes: '2026-11', q: 1 }, { email: 'pag1@x.com', mes: '2026-99', q: 1 }, { email: 'pag1@x.com', mes: '2026-11', q: 7 }, { email: 'pag1@x.com', mes: '2026-11', q: 1, valor: -5 }] });
  assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.pagamentos.restaurados, bk.pagamentos.length); assert.equal(r.j.pagamentos.ignorados, 4);
  const L = async (mot, mes, q) => (await env.DB.prepare('SELECT * FROM pagamentos WHERE usuario_id=? AND mes=? AND q=?').bind(mot, mes, q).first());
  assert.equal((await L(idP2, '2026-11', 2)).valor, 500); assert.ok(await L(idP1, '2026-11', 1), 'apagado voltou'); assert.equal((await L(idP2, '2026-12', 1)).valor, 77, 'ausente do arquivo não é apagado');
  const n1 = (await env.DB.prepare('SELECT COUNT(*) c FROM pagamentos').first()).c;
  const r2 = await call('joao@x.com', 'POST', '/api/backup', bk); assert.equal(r2.s, 200); // idempotente
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM pagamentos').first()).c, n1);
  const r3 = await call('joao@x.com', 'POST', '/api/backup', { v: 3, dias: [] }); assert.equal(r3.s, 200); assert.deepEqual(r3.j.pagamentos, { restaurados: 0, ignorados: 0 }, 'backup antigo sem o campo');
  assert.equal((await call('pag1@x.com', 'POST', '/api/backup', bk)).j.erro, 'so_gestor');
});
await T('migração 0004: idempotente, aditiva e esquema v3 em bancos antigos', async () => {
  const fs = await import('node:fs'), d = novoD1(new URL('./schema_legado.sql', import.meta.url).pathname);
  const sql = fs.readFileSync(new URL('../migrations/0004_meta_pessoal_e_pagamentos.sql', import.meta.url), 'utf8');
  d._db.exec(sql); d._db.exec(sql);
  d._db.exec("INSERT INTO metas_pessoais (usuario_id) VALUES ('u'); INSERT INTO pagamentos (usuario_id,mes,q) VALUES ('u','2026-11',1)");
  assert.throws(() => d._db.exec("INSERT INTO pagamentos (usuario_id,mes,q) VALUES ('u','2026-11',1)"), /UNIQUE/);
  const m = d._db.prepare('SELECT mes,pt,pv FROM metas_pessoais').get(); assert.deepEqual({ ...m }, { mes: 0, pt: 'sem', pv: 0 });
});
await T('excluir usuário limpa meta e pagamentos dele', async () => {
  const r = await call('joao@x.com', 'POST', '/api/usuarios', { email: 'tmp@x.com', nome: 'Tmp', motorista: true, emps: ['ea'] }); const id = r.j.id;
  await call('tmp@x.com', 'PUT', '/api/meta-pessoal', { mes: 10, pt: 'sem', pv: 1 }); await call('joao@x.com', 'PUT', '/api/pagamentos', { mot: id, mes: '2026-11', q: 1, pago: true });
  assert.equal((await call('joao@x.com', 'DELETE', '/api/usuarios/' + id)).s, 200);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM metas_pessoais WHERE usuario_id=?').bind(id).first()).c, 0);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM pagamentos WHERE usuario_id=?').bind(id).first()).c, 0);
});
await T('Access configurado pelos nomes em português (DOMINIO_EQUIPE/POLITICA_AUD) e com espaços sobrando', async () => {
  const e2 = { ...env, TEAM_DOMAIN: undefined, POLICY_AUD: undefined, DOMINIO_EQUIPE: ' ' + TEAM + ' ', POLITICA_AUD: AUD + '\n' };
  const r = await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), e2);
  assert.equal(r.status, 200);
  const r2 = await handle(new Request('https://a.com/api/boot', { headers: { 'cf-access-jwt-assertion': em.emitir('chefe@x.com') } }), { ...e2, POLITICA_AUD: 'outra' });
  assert.equal(r2.status, 401);
});

/* ===================== revisão independente: achados 1 a 9 ===================== */
const novoEnv = (extra = {}) => ({ DB: novoD1(new URL('../schema.sql', import.meta.url).pathname), TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, GESTOR_INICIAL: 'chefe@x.com', PERMITIR_DATA_FUTURA: '1', ...extra });
const callE = async (e, email, method, path, body, hdr = {}, emissor = em) => {
  const h = { 'x-app': '1', 'content-type': 'application/json', ...hdr };
  if (email && !h['cf-access-jwt-assertion']) h['cf-access-jwt-assertion'] = emissor.emitir(email);
  const r = await handle(new Request('https://app.exemplo.com' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), e);
  return { s: r.status, j: await r.json(), h: r.headers };
};

await T('1) PUT /config com empresas:[] não apaga nada quando já há empresas (400 empresas_vazias)', async () => {
  const e = novoEnv(), c = (m, p, b) => callE(e, 'chefe@x.com', m, p, b);
  assert.equal((await c('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4, regras: [{ dia: -1, min: 1, tipo: 'fixo', val: 5 }] }] })).s, 200);
  const u = await c('POST', '/api/usuarios', { email: 'm@x.com', motorista: true, emps: ['ea'] }); assert.equal(u.s, 200);
  const r = await c('PUT', '/api/config', { empresas: [] }); assert.equal(r.s, 400); assert.equal(r.j.erro, 'empresas_vazias');
  const q = async (t) => (await e.DB.prepare(`SELECT COUNT(*) c FROM ${t}`).first()).c;
  assert.deepEqual([await q('empresas'), await q('empresa_regras'), await q('usuario_empresas')], [1, 1, 1], 'nada foi apagado');
  assert.equal((await c('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A2', un: 5 }] })).s, 200, 'lista não vazia continua valendo');
});
await T('1) empresas:[] é aceito só enquanto o banco não tem empresas', async () => {
  const e = novoEnv(); const r = await callE(e, 'chefe@x.com', 'PUT', '/api/config', { empresas: [] });
  assert.equal(r.s, 200); assert.deepEqual(r.j.config.empresas, []);
});
await T('2) ids de empresa repetidos no PUT /config: 400 empresa_repetida (não 500) e nada muda', async () => {
  const e = novoEnv(), c = (m, p, b) => callE(e, 'chefe@x.com', m, p, b);
  await c('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }] });
  for (const emps of [[{ id: 'ea', nome: 'A', regras: [{ dia: -1, min: 1, val: 1 }] }, { id: 'ea', nome: 'B', regras: [{ dia: -1, min: 2, val: 2 }] }], [{ id: 'x y', nome: 'A' }, { id: 'xy', nome: 'B' }], [{ nome: 'A' }, { id: 'e0', nome: 'B' }]]) {
    const r = await c('PUT', '/api/config', { empresas: emps }); assert.equal(r.s, 400, JSON.stringify(emps)); assert.equal(r.j.erro, 'empresa_repetida');
  }
  const cfg = (await c('GET', '/api/boot')).j.config; assert.deepEqual(cfg.empresas.map((x) => [x.id, x.nome]), [['ea', 'A']]);
  const b = await c('POST', '/api/backup', { v: 3, config: { empresas: [{ id: 'z', nome: 'Z' }, { id: 'z', nome: 'Z2' }] }, dias: [] }); assert.equal(b.j.erro, 'empresa_repetida', 'restauração também');
});
await T('3) falha da busca de chaves do Access vira 503 acesso_indisponivel (Retry-After 5); token inválido continua 401', async () => {
  const H = 'falha.cloudflareaccess.com', em3 = criarEmissor(H, AUD); emPorHost[H] = em3;
  const e = novoEnv({ TEAM_DOMAIN: H }), c = (email, tok) => callE(e, email, 'GET', '/api/boot', null, tok ? { 'cf-access-jwt-assertion': tok } : {}, em3);
  jwksFalha = H;
  let r = await c('chefe@x.com'); assert.equal(r.s, 503); assert.equal(r.j.erro, 'acesso_indisponivel'); assert.equal(r.h.get('retry-after'), '5');
  assert.equal((await c('chefe@x.com', 'lixo.lixo.lixo')).s, 401, 'token malformado não depende das chaves');
  assert.equal((await callE(e, null, 'GET', '/api/boot')).s, 401, 'sem token');
  jwksFalha = '';
  r = await c('chefe@x.com', em3.emitir('chefe@x.com', {}, 'k1', em3.outra)); assert.equal(r.s, 401); assert.equal(r.j.erro, 'nao_autenticado', 'assinatura de outra chave');
  r = await c('chefe@x.com'); assert.equal(r.s, 200, 'voltou ao normal sem derrubar nada');
  jwksFalha = H; // já há chaves em cache: token conhecido segue válido; kid desconhecido não consegue atualizar -> indisponível, não inválido
  assert.equal((await c('chefe@x.com')).s, 200, 'cache cobre a queda');
  r = await c('chefe@x.com', em3.emitir('chefe@x.com', {}, 'k9')); assert.equal(r.s, 503); assert.equal(r.h.get('retry-after'), '5');
  jwksFalha = '';
});
await T('4) caminho malformado (%zz) é 400 caminho_invalido, antes de qualquer outra coisa', async () => {
  const e = novoEnv();
  for (const [m, p] of [['GET', '/api/%zz'], ['GET', '/api/dias/%E0%A4%A/2026-01-01'], ['PUT', '/api/config/%']]) {
    const r = await callE(e, null, m, p); assert.equal(r.s, 400, p); assert.equal(r.j.erro, 'caminho_invalido');
  }
  assert.equal((await callE(novoEnv({ DB: undefined }), null, 'GET', '/api/%zz')).s, 400, 'nem o banco é consultado');
  assert.equal((await callE(e, 'chefe@x.com', 'GET', '/api/bo%6Ft')).s, 200, 'escape válido continua funcionando');
});
await T('5) PUT de dia que já existe sem ?v: 409 conflito com o dia atual; dia novo sem ?v, exclusão, ?de= e desfazer seguem', async () => {
  const e = novoEnv(), g = (m, p, b, h) => callE(e, 'chefe@x.com', m, p, b, h);
  await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }] });
  const id = (await g('POST', '/api/usuarios', { email: 'm@x.com', nome: 'M', motorista: true, emps: ['ea'] })).j.id;
  const rota = (ent, ini = '08:00', fim = '10:00') => ({ rotas: [{ emp: 'ea', ent, fal: 0, ini, fim }] }), P = (d) => `/api/dias/${id}/${d}`;
  let r = await g('PUT', P('2026-12-01'), rota(10)); assert.equal(r.s, 200, 'dia novo sem v'); const v1 = r.j.v;
  r = await g('PUT', P('2026-12-01'), rota(99)); assert.equal(r.s, 409); assert.equal(r.j.erro, 'conflito'); assert.equal(r.j.atual.ent, 10); assert.equal(r.j.v, v1);
  assert.equal((await g('GET', `/api/dias?de=2026-12-01&ate=2026-12-01`)).j.dias[0].dia.ent, 10, 'nada foi sobrescrito');
  assert.equal((await g('PUT', P('2026-12-01') + '?v=' + encodeURIComponent(v1), rota(11))).s, 200, 'com v segue normal');
  // mudança de data: origem existe e v ausente -> conflito; com v, move
  const vo = (await g('GET', `/api/dias?de=2026-12-01&ate=2026-12-01`)).j.dias[0].v;
  r = await g('PUT', P('2026-12-02') + '?de=2026-12-01', rota(12)); assert.equal(r.s, 409); assert.equal(r.j.erro, 'conflito');
  assert.equal((await g('PUT', P('2026-12-02') + '?de=2026-12-01&v=' + encodeURIComponent(vo), rota(12))).s, 200);
  assert.deepEqual((await g('GET', '/api/boot')).j.dias.map((d) => d.data), ['2026-12-02']);
  // exclusão sem v continua permitida; depois o dia é novo de novo
  assert.equal((await g('DELETE', P('2026-12-02'))).s, 200); assert.equal((await g('PUT', P('2026-12-02'), rota(13))).s, 200, 'recriar sem v');
  // dois "dias novos" sem v ao mesmo tempo: só um vale (guarda na transação)
  const dois = await Promise.all([14, 15].map((n) => g('PUT', P('2026-12-03'), rota(n)))); assert.deepEqual(dois.map((x) => x.s).sort(), [200, 409]);
  // desfazer exclusão do motorista (sem v, dia inexistente) mantém o preço salvo
  const mot = (m, p, b) => callE(e, 'm@x.com', m, p, b);
  await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 7 }] });
  const dm = await mot('PUT', P('2026-12-01'), rota(20)); assert.equal(dm.s, 200, JSON.stringify(dm.j));
  assert.equal((await mot('DELETE', P('2026-12-01'))).s, 200);
  r = await mot('PUT', P('2026-12-01'), rota(20)); assert.equal(r.s, 200); assert.equal(r.j.dia.rotas[0].un, 7);
  assert.equal((await mot('PUT', P('2026-12-01'), rota(21))).s, 409, 'motorista também precisa de v');
});
await T('6) TEAM_DOMAIN/DOMINIO_EQUIPE com "https://" e "/" no fim funcionam', async () => {
  for (const v of ['https://' + TEAM, 'https://' + TEAM + '/', ' HTTPS://' + TEAM + '// ', TEAM + '/']) {
    const e = novoEnv({ TEAM_DOMAIN: undefined, DOMINIO_EQUIPE: v });
    assert.equal((await callE(e, 'chefe@x.com', 'GET', '/api/boot')).s, 200, JSON.stringify(v));
    assert.equal((await callE({ ...e, TEAM_DOMAIN: v, DOMINIO_EQUIPE: undefined }, 'chefe@x.com', 'GET', '/api/boot')).s, 200);
  }
  assert.equal((await callE(novoEnv({ TEAM_DOMAIN: 'https://outra.com/' }), 'chefe@x.com', 'GET', '/api/boot')).s, 401, 'host errado continua recusado');
});
await T('7) pedidos de liberação: no máximo 20 abertos por motorista (429 muitos_pedidos); boot do gestor devolve os 200 mais recentes', async () => {
  const e = novoEnv(), g = (m, p, b) => callE(e, 'chefe@x.com', m, p, b), mot = (m, p, b) => callE(e, 'm@x.com', m, p, b);
  await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }] });
  await g('POST', '/api/usuarios', { email: 'm@x.com', nome: 'M', motorista: true, emps: ['ea'] });
  for (let d = 1; d <= 20; d++) { const r = await mot('POST', '/api/pedidos', { data: '2026-11-' + String(d).padStart(2, '0'), motivo: 'esqueci' }); assert.equal(r.s, 200, d + JSON.stringify(r.j)); }
  let r = await mot('POST', '/api/pedidos', { data: '2026-11-21', motivo: 'esqueci' }); assert.equal(r.s, 429); assert.equal(r.j.erro, 'muitos_pedidos');
  r = await mot('POST', '/api/pedidos', { data: '2026-11-05', motivo: 'esqueci' }); assert.equal(r.s, 200); assert.equal(r.j.repetido, true, 'repetir um pedido aberto não conta');
  const abertos = (await e.DB.prepare("SELECT COUNT(*) c FROM pedidos_liberacao WHERE status='aberto'").first()).c; assert.equal(abertos, 20);
  // resolver um libera vaga
  const pid = (await g('GET', '/api/boot')).j.pedidos[0].id; assert.equal((await g('POST', '/api/pedidos/' + pid, { acao: 'recusar' })).s, 200);
  assert.equal((await mot('POST', '/api/pedidos', { data: '2026-11-21', motivo: 'esqueci' })).s, 200);
  // 250 pedidos abertos (de motoristas diferentes, direto no banco): o gestor recebe só os 200 mais recentes, em ordem cronológica
  await e.DB.prepare('DELETE FROM pedidos_liberacao').run();
  for (let i = 0; i < 250; i++) await e.DB.prepare("INSERT INTO pedidos_liberacao (id,mot_id,data,motivo,criado) VALUES (?,?,?,?,?)").bind('p' + i, 'x' + i, '2026-11-01', 'm', '2026-11-02 10:' + String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0')).run();
  const ped = (await g('GET', '/api/boot')).j.pedidos;
  assert.equal(ped.length, 200); assert.equal(ped[0].id, 'p50'); assert.equal(ped[199].id, 'p249');
});
await T('8) gatilhos de limites existem em banco criado pela API e o esquema v3 migra para v4 sem perder dados', async () => {
  const fs = await import('node:fs'), { TABELAS } = await import('../server/esquema.js');
  const doEsquema = TABELAS.filter((q) => /CREATE TRIGGER/.test(q)).map((q) => /TRIGGER IF NOT EXISTS (\w+)/.exec(q)[1]).sort();
  assert.equal(doEsquema.length, 6);
  const nomesDe = (arq) => [...fs.readFileSync(new URL('../' + arq, import.meta.url), 'utf8').matchAll(/CREATE TRIGGER IF NOT EXISTS (\w+)/g)].map((x) => x[1]).sort();
  for (const arq of ['schema.sql', 'migrations/0003_meta_e_limites.sql', 'migrations/0005_gatilhos_limites_idempotente.sql']) assert.deepEqual(nomesDe(arq), doEsquema, arq);
  // banco v3 de produção: criado pela API, sem gatilhos, com dados (inclusive um valor antigo ruim)
  const e = novoEnv(); semGatilhos(e.DB); assert.deepEqual(nomesGatilhos(e.DB), []);
  e.DB._db.exec("INSERT INTO meta (chave,valor) VALUES ('esquema','3')");
  e.DB._db.exec("INSERT INTO usuarios (id,email,motorista) VALUES ('ux','mx@x.com',1); INSERT INTO empresas (id,nome,un) VALUES ('ea','A',4); INSERT INTO usuario_empresas VALUES ('ux','ea');"
    + "INSERT INTO dias (usuario_id,data,ent,gan) VALUES ('ux','2026-10-01',-5,10),('ux','2026-10-02',7,30); INSERT INTO dia_rotas (usuario_id,data,ord,emp_id,ent) VALUES ('ux','2026-10-02',0,'ea',7)");
  const antes = e.DB._db.prepare('SELECT * FROM dias ORDER BY data').all();
  const r = await callE(e, 'chefe@x.com', 'GET', '/api/boot'); assert.equal(r.s, 200);
  assert.deepEqual(nomesGatilhos(e.DB), doEsquema, 'gatilhos criados na 1ª requisição');
  assert.equal(e.DB._db.prepare("SELECT valor FROM meta WHERE chave='esquema'").get().valor, '10');
  assert.deepEqual(e.DB._db.prepare('SELECT * FROM dias ORDER BY data').all(), antes, 'dados intactos (inclusive o antigo ruim)');
  assert.equal(e.DB._db.prepare('SELECT COUNT(*) c FROM dia_rotas').get().c, 1);
  // 2ª requisição não refaz DDL; reaplicar é idempotente
  for (const q of TABELAS) e.DB._db.exec(q);
  assert.deepEqual(nomesGatilhos(e.DB), doEsquema);
  // limites valem para o que é novo; gravação legítima passa
  assert.throws(() => e.DB._db.exec("INSERT INTO dias (usuario_id,data,ent) VALUES ('ux','2026-10-03',-1)"), /negativo/);
  assert.throws(() => e.DB._db.exec("UPDATE empresas SET meta_suc=101 WHERE id='ea'"), /fora do limite/);
  const w = await callE(e, 'chefe@x.com', 'PUT', '/api/dias/ux/2026-10-04', { rotas: [{ emp: 'ea', ent: 0, fal: 0, par: 0, km: 0, hr: 0, bex: -3 }] }); assert.equal(w.s, 200, JSON.stringify(w.j));
  assert.equal((await callE(e, 'chefe@x.com', 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 0, fx: 0, metaGanho: 0, metaSuc: 100 }] })).s, 200, 'limites legítimos (0 e 100) passam');
  // reverter: DROP TRIGGER dos 6 gatilhos e (opcional) meta esquema=3; o código v3 funciona igual com os gatilhos presentes ou não
  for (const n of doEsquema) e.DB._db.exec('DROP TRIGGER ' + n); assert.deepEqual(nomesGatilhos(e.DB), []);
});
await T('datas de pagamento por empresa: grava, valida, histórico, app antigo não apaga, banco existente ganha as colunas', async () => {
  const env = novoEnv(), call = (quem, m, u, b) => callE(env, quem, m, u, b); await call('chefe@x.com', 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }, { id: 'eb', nome: 'B', un: 3 }] });
  const pg = async () => (await env.DB.prepare('SELECT id,pg1,pg2 FROM empresas ORDER BY ordem,nome').all()).results;
  const era = (await call('chefe@x.com', 'GET', '/api/boot')).j.config, E0 = era.empresas[0]; assert.deepEqual([E0.pg1, E0.pg2], [0, 0]);
  const com = (x) => ({ empresas: era.empresas.map((e, i) => (i ? e : { ...e, ...x })) }), put = (b) => call('chefe@x.com', 'PUT', '/api/config', b);
  let r = await put(com({ pg1: 5, pg2: 20 })); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.deepEqual([r.j.config.empresas[0].pg1, r.j.config.empresas[0].pg2], [5, 20]);
  assert.match((await env.DB.prepare("SELECT resumo FROM auditoria WHERE acao='config' ORDER BY id DESC LIMIT 1").first()).resumo, /pagamento de sem data para quinzenal, 1ª no dia 5 e 2ª no dia 20/);
  // app antigo salva a empresa sem os campos: as datas ficam
  const { pg1, pg2, ...velha } = E0; r = await put({ empresas: [{ ...velha, metaSuc: 91 }, ...era.empresas.slice(1)] }); assert.equal(r.s, 200); let l = (await pg())[0]; assert.deepEqual([l.pg1, l.pg2], [5, 20]);
  for (const ruim of [32, -1, 2.5]) { r = await put(com({ pg1: ruim })); assert.equal(r.s, 400, 'dia ' + ruim); }
  r = await put(com({ pg1: 0, pg2: 31 })); l = (await pg())[0]; assert.deepEqual([l.pg1, l.pg2], [0, 31], '0 apaga');
  // motorista desligado da empresa continua vendo a data dos dias que fez nela
  await put(com({ pg1: 5, pg2: 20 })); env.DB._db.exec("INSERT INTO usuarios (id,email,motorista) VALUES ('ux','mx@x.com',1); INSERT INTO usuario_empresas VALUES ('ux','eb'); INSERT INTO dias (usuario_id,data,ent,gan) VALUES ('ux','2026-12-02',7,28); INSERT INTO dia_rotas (usuario_id,data,ord,emp_id,ent) VALUES ('ux','2026-12-02',0,'ea',7)");
  r = await call('mx@x.com', 'GET', '/api/boot'); assert.deepEqual(r.j.config.empresas.map((e) => e.id), ['eb'], 'não volta para a escolha da rota'); assert.deepEqual(r.j.pgEmps, [{ id: 'ea', nome: 'A', pg1: 5, pg2: 20, pag: null }]);
  await put(era);
  // banco que já existia: as colunas entram sem mexer nos dados, e repetir não falha
  const { garantirEsquema } = await import('../server/api.js'); const antes = (await env.DB.prepare('SELECT id,nome,un FROM empresas ORDER BY id').all()).results;
  env.DB._db.exec("ALTER TABLE empresas DROP COLUMN pg1; ALTER TABLE empresas DROP COLUMN pg2; ALTER TABLE empresas DROP COLUMN pag; DROP TABLE pagamentos_empresa; UPDATE meta SET valor='8' WHERE chave='esquema'");
  const novo = { ...env, DB: Object.create(env.DB) }; await garantirEsquema(novo); assert.deepEqual((await env.DB.prepare('SELECT id,nome,un FROM empresas ORDER BY id').all()).results, antes); assert.equal((await pg())[0].pg1, 0);
  env.DB._db.exec("UPDATE meta SET valor='8' WHERE chave='esquema'"); await garantirEsquema({ ...env, DB: Object.create(env.DB) }); assert.equal((await env.DB.prepare("SELECT valor FROM meta WHERE chave='esquema'").first()).valor, '10');
});
await T('regra de pagamento por empresa: semanal, mensal e outro intervalo; app antigo não apaga; inválida é recusada', async () => {
  const env = novoEnv(), call = (q, m, u, b) => callE(env, q, m, u, b), put = (pag, o = {}) => call('chefe@x.com', 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4, ...(pag === undefined ? {} : { pag }), ...o }] });
  const audit = async () => (await env.DB.prepare("SELECT resumo FROM auditoria WHERE acao='config' ORDER BY id DESC LIMIT 1").first()).resumo;
  let r = await put(); assert.equal(r.j.config.empresas[0].pag, null);
  for (const g of [{ t: 'sem', fecha: 6, dia: 5, mais: 1 }, { t: 'mes', fecha: 31, dia: 10 }, { t: 'dias', cada: 10, ini: '2026-12-01', apos: 5 }]) {
    r = await put({ ...g, lixo: 1 }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.deepEqual(r.j.config.empresas[0].pag, g);
    r = await put(undefined, { un: 5 }); assert.deepEqual(r.j.config.empresas[0].pag, g, 'sem o campo, a regra fica');
  }
  await put({ t: 'mes', fecha: 31, dia: 10 }); assert.match(await audit(), /pagamento de a cada 10 dias, 5 dias depois do fim para mensal, dia 10/);
  for (const ruim of [{ t: 'x' }, { t: 'sem', fecha: 7, dia: 1 }, { t: 'sem', fecha: 1 }, { t: 'mes', fecha: 0, dia: 5 }, { t: 'mes', fecha: 31, dia: 2.5 }, { t: 'mes', fecha: 31, dia: '' }, { t: 'dias', cada: 0, ini: '2026-12-01' }, { t: 'dias', cada: 7, ini: '2026-13-01' }]) { r = await put(ruim); assert.equal(r.s, 400, JSON.stringify(ruim)); }
  r = await put(null); assert.equal(r.j.config.empresas[0].pag, null, 'volta para quinzenal');
});
await T('pagamentos por empresa e período: marcar, repetir, valor, vários, desfazer, permissão, backup e exclusão', async () => {
  const env = novoEnv(), call = (q, m, u, b) => callE(env, q, m, u, b), G = 'chefe@x.com';
  await call(G, 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4, pag: { t: 'sem', fecha: 6, dia: 5 } }, { id: 'eb', nome: 'B', un: 3 }] });
  env.DB._db.exec("INSERT INTO usuarios (id,email,nome,motorista) VALUES ('ux','mx@x.com','Zé',1),('uy','my@x.com','Bia',1); INSERT INTO usuario_empresas VALUES ('ux','ea'),('uy','ea')");
  const pag = (itens, pago = true, quem = G) => call(quem, 'PUT', '/api/pagamentos/empresa', { pago, itens }), I = (o = {}) => ({ mot: 'ux', emp: 'ea', ini: '2026-11-15', fim: '2026-11-21', ...o });
  const na = async () => (await env.DB.prepare("SELECT COUNT(*) c FROM auditoria WHERE acao='pagamento'").first()).c;
  let r = await pag([I()]); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.marcados, 1); assert.deepEqual([r.j.pagEmp[0].emp, r.j.pagEmp[0].ini, r.j.pagEmp[0].valor], ['ea', '2026-11-15', null]);
  assert.match((await env.DB.prepare("SELECT resumo FROM auditoria WHERE acao='pagamento'").first()).resumo, /^Marcou como pago: Zé, A, 15 a 21\/11$/);
  r = await pag([I()]); assert.equal(r.j.marcados, 0, 'repetir não muda'); assert.equal(await na(), 1);
  r = await pag([I({ valor: 123.456 }), I({ mot: 'uy' })]); assert.equal(r.j.marcados, 2); assert.equal(r.j.pagEmp.find((p) => p.mot === 'ux').valor, 123.46);
  assert.equal((await pag([I()], true, 'mx@x.com')).s, 403);
  for (const [o, e] of [[{ mot: 'zz' }, 'motorista_inexistente'], [{ emp: 'zz' }, 'empresa_inexistente'], [{ ini: '2026-11-31' }, 'periodo_invalido'], [{ fim: '2026-11-01' }, 'periodo_invalido'], [{ ini: '2026-01-01' }, 'periodo_invalido'], [{ ini: '2099-01-01', fim: '2099-01-07' }, 'periodo_aberto'], [{ valor: 'x' }, 'valor_invalido']]) { r = await pag([I({ mot: 'uy', ini: '2026-11-08', fim: '2026-11-14' }), I(o)]); assert.equal(r.s, 400, e); assert.equal(r.j.erro, e); }
  assert.equal((await env.DB.prepare('SELECT COUNT(*) c FROM pagamentos_empresa').first()).c, 2, 'um item ruim não grava nenhum');
  // cada motorista só recebe as suas baixas
  assert.deepEqual((await call('mx@x.com', 'GET', '/api/boot')).j.pagEmp.map((p) => p.mot), ['ux']); assert.equal((await call(G, 'GET', '/api/boot')).j.pagEmp.length, 2);
  const bk = (await call(G, 'GET', '/api/backup')).j; assert.equal(bk.pagEmp.length, 2); assert.equal(bk.pagEmp.find((p) => p.email === 'mx@x.com').valor, 123.46);
  r = await pag([I()], false); assert.equal(r.j.marcados, 1); assert.deepEqual(r.j.pagEmp.map((p) => p.mot), ['uy']);
  r = await call(G, 'POST', '/api/backup', bk); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal((await env.DB.prepare("SELECT valor v FROM pagamentos_empresa WHERE usuario_id='ux'").first()).v, 123.46);
  // bruto guardado, completar uma vez só, corrigir o valor sem mudar a data, ex-motorista, e o app antigo não paga por cima
  const K = { mot: 'uy', emp: 'ea', ini: '2026-11-01', fim: '2026-11-07' }, linha = () => env.DB._db.prepare("SELECT valor v,bruto b,pago_em e FROM pagamentos_empresa WHERE usuario_id='uy' AND ini='2026-11-01'").get();
  assert.equal((await pag([{ ...K, bruto: 130, mais: 30, antes: 100 }])).j.erro, 'pagamento_mudou'); await pag([{ ...K, bruto: 100 }]); env.DB._db.exec("UPDATE pagamentos_empresa SET pago_em='2026-11-13 10:00:00' WHERE ini='2026-11-01'; UPDATE usuarios SET motorista=0 WHERE id='uy'");
  r = await pag([{ ...K, bruto: 130, mais: 30, antes: 100 }]); assert.equal(r.j.marcados, 1); assert.deepEqual([linha().v, linha().b], [null, 130]); r = await pag([{ ...K, bruto: 130, mais: 30, antes: 100 }]); assert.equal(r.j.marcados, 0, 'repetir não soma de novo');
  r = await pag([{ ...K, bruto: 150, mais: 50, antes: 100 }]); assert.equal(r.j.erro, 'pagamento_mudou', 'outro gestor já completou'); assert.equal((await pag([{ ...K, ini: '2026-10-01', fim: '2026-10-07', valor: 5, alterar: true }])).j.erro, 'pagamento_mudou', 'alterar não recria baixa desfeita'); await pag([{ ...K, bruto: 150, mais: 15, antes: 130 }]); assert.deepEqual([linha().v, linha().b], [145, 150]); await pag([{ ...K, valor: 120 }]); assert.deepEqual([linha().v, linha().b, linha().e], [120, 150, '2026-11-13 10:00:00']); env.DB._db.exec("UPDATE usuarios SET motorista=1 WHERE id='uy'");
  r = await call(G, 'PUT', '/api/pagamentos', { mot: 'uy', mes: '2026-11', q: 1, pago: true }); assert.equal(r.s, 409); assert.match(r.j.msg, /Atualize o app/); assert.equal((await call(G, 'PUT', '/api/pagamentos/lote', { mes: '2026-11', q: 1, itens: [{ mot: 'uy' }] })).s, 409);
  await call(G, 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4, pag: null }, { id: 'eb', nome: 'B', un: 3 }] }); assert.equal((await call(G, 'PUT', '/api/pagamentos', { mot: 'uy', mes: '2026-11', q: 1, pago: true })).s, 409, 'parte dos dias já paga'); assert.equal((await call(G, 'PUT', '/api/pagamentos', { mot: 'uy', mes: '2026-10', q: 1, pago: true })).s, 200);
  await call(G, 'DELETE', '/api/usuarios/uy'); assert.equal((await env.DB.prepare("SELECT COUNT(*) c FROM pagamentos_empresa WHERE usuario_id='uy'").first()).c, 0);
});
await T('8) migração 0005 é idempotente, aditiva e não toca em dados antigos nem na tabela meta', async () => {
  const fs = await import('node:fs'), d = novoD1(new URL('../schema.sql', import.meta.url).pathname); semGatilhos(d);
  d._db.exec("INSERT INTO usuarios (id,email) VALUES ('u','u@x.com'); INSERT INTO dias (usuario_id,data,ent) VALUES ('u','2026-01-01',-5)");
  const sql = fs.readFileSync(new URL('../migrations/0005_gatilhos_limites_idempotente.sql', import.meta.url), 'utf8');
  d._db.exec(sql); d._db.exec(sql);
  assert.equal(nomesGatilhos(d).length, 6); assert.equal(d._db.prepare('SELECT ent FROM dias').get().ent, -5);
  assert.equal(d._db.prepare('SELECT COUNT(*) c FROM meta').get().c, 0, 'não grava a versão do esquema');
  assert.doesNotMatch(sql + fs.readFileSync(new URL('../migrations/0003_meta_e_limites.sql', import.meta.url), 'utf8') + fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'), /entregas/i, 'comentários citam Space Logistics');
});
await T('8) banco antigo (JSON) migrado também ganha os gatilhos', async () => {
  const old = novoD1(new URL('./schema_legado.sql', import.meta.url).pathname);
  await old.prepare("INSERT INTO usuarios (id,email,nome,gestor,motorista,emps,ativo) VALUES ('uc','chefe@x.com','Chefe',1,0,'[]',1)").run();
  assert.equal((await callE({ ...env, DB: old }, 'chefe@x.com', 'GET', '/api/boot')).s, 200);
  assert.equal(nomesGatilhos(old).length, 6);
});
await T('9) restauração de backup: horário "99:99" é recusado (v3 e v2); corpo grande pelo content-length; config só muda se mudou', async () => {
  const e = novoEnv(), g = (m, p, b, h) => callE(e, 'chefe@x.com', m, p, b, h);
  await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }] });
  const id = (await g('POST', '/api/usuarios', { email: 'm@x.com', nome: 'M', motorista: true, emps: ['ea'] })).j.id;
  const rota = (ini, fim, ent = 10) => ({ emp: 'ea', ent, fal: 0, ini, fim });
  const bk = { v: 3, dias: [{ email: 'm@x.com', data: '2026-11-01', dia: { rotas: [rota('99:99', '10:00')] } }, { email: 'm@x.com', data: '2026-11-02', dia: { rotas: [rota('08:00', '24:00')] } },
    { email: 'm@x.com', data: '2026-11-03', dia: { rotas: [rota('08:00', '10:30')] } }] };
  let r = await g('POST', '/api/backup', bk); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal(r.j.ignorados, 2); assert.deepEqual(r.j.invalidos.map((x) => [x.data, x.erro]), [['2026-11-01', 'horario_invalido'], ['2026-11-02', 'horario_invalido']]);
  assert.deepEqual(e.DB._db.prepare('SELECT data FROM dias ORDER BY data').all().map((x) => x.data), ['2026-11-03']);
  assert.equal(e.DB._db.prepare("SELECT COUNT(*) c FROM dia_rotas WHERE ini='99:99'").get().c, 0);
  r = await g('POST', '/api/backup', { modo: 'v2', motorista: id, e: { '2026-11-10': { ent: 5, ini: '08:00', fim: '99:99' }, '2026-11-11': { ent: 5, ini: '08:00', fim: '09:00' } } });
  assert.equal(r.s, 200, JSON.stringify(r.j)); assert.deepEqual(r.j.invalidos.map((x) => [x.data, x.erro]), [['2026-11-10', 'horario_invalido']]);
  assert.deepEqual(e.DB._db.prepare("SELECT data FROM dias WHERE data>='2026-11-10'").all().map((x) => x.data), ['2026-11-11']);
  // content-length declarado acima do limite: 413 sem ler o corpo
  r = await g('POST', '/api/backup', { v: 3, dias: [] }, { 'content-length': String(41 * 1024 * 1024) }); assert.equal(r.s, 413);
  r = await g('POST', '/api/backup', { v: 3, dias: [], sobra: 'x'.repeat(3 * 1024 * 1024) }); assert.equal(r.s, 200, 'backup de anos cabe');
  r = await g('PUT', '/api/config', {}, { 'content-length': String(3 * 1024 * 1024) }); assert.equal(r.s, 413, 'fora do backup o limite segue 2 MB');
  // cfgMudou: restaurar o próprio backup não mexe na versão da config; mudar uma empresa mexe
  const cv = async () => (await g('GET', '/api/boot')).j.cv, backup = (await g('GET', '/api/backup')).j;
  const v0 = await cv(); assert.equal((await g('POST', '/api/backup', backup)).s, 200); assert.equal(await cv(), v0, 'config igual: versão intacta');
  const n0 = e.DB._db.prepare("SELECT COUNT(*) c FROM auditoria WHERE acao='config'").get().c;
  await new Promise((ok) => setTimeout(ok, 5));
  backup.config.empresas[0].un = 5; assert.equal((await g('POST', '/api/backup', backup)).s, 200); assert.notEqual(await cv(), v0, 'config mudou: versão nova');
  assert.equal(e.DB._db.prepare('SELECT un FROM empresas WHERE id=?').get('ea').un, 5); assert.ok(n0 >= 0);
});
await T('conferência: boot do gestor, versão do dia, só gestor, some quando o dia muda', async () => {
  const P = `/api/dias/${idMaria}/2026-12-17`, mk = (ent) => ({ rotas: [{ emp: 'eb', un: 2, ent, fal: 0, ini: '08:00', fim: '09:00' }] });
  let r = await call(G2, 'PUT', P, mk(80)); assert.equal(r.s, 200, JSON.stringify(r.j)); const v = r.j.v, C = (b, q = G2) => call(q, 'PUT', '/api/conferencias', { mot: idMaria, data: '2026-12-17', v, ok: true, ...b });
  const tem = async () => (await call(G2, 'GET', '/api/boot')).j.conferidos.some((x) => x.mot === idMaria && x.data === '2026-12-17');
  assert.equal(await tem(), false); assert.equal((await C({ v: '0' })).j.erro, 'conflito'); assert.equal((await C({}, 'maria@x.com')).j.erro, 'so_gestor'); assert.equal((await C({ ok: 1 })).j.erro, 'conferencia_invalida'); assert.equal((await C({ data: '2026-12-18' })).s, 404);
  assert.equal((await C({})).s, 200); assert.equal(await tem(), true); assert.equal((await call('maria@x.com', 'GET', '/api/boot')).j.conferidos, undefined, 'motorista não recebe');
  assert.equal((await C({ ok: false })).s, 200); assert.equal(await tem(), false); assert.equal((await C({})).s, 200);
  r = await call(G2, 'PUT', P + '?v=' + encodeURIComponent(v), mk(81)); assert.equal(r.s, 200); assert.equal(await tem(), false, 'dia alterado volta a pedir conferência');
  assert.equal((await call(G2, 'DELETE', P)).s, 200);
});
console.log(`\n${ok} testes de servidor OK`);
