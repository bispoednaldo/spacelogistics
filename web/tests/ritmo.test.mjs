// Previsão do mês, aviso de ausência, mudança de data e datas recusadas.
import assert from 'node:assert/strict';
import CALC from '../public/lib/calc.js';
import { handle, _limpaLimite } from '../server/api.js';
import { novoD1, comVersao } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';

let ok = 0; const T = async (nome, f) => { await f(); ok++; console.log('✓', nome); };
// motorista de fim de semana: 05, 06, 12 e 13/12/2026
const fds = [['2026-12-05', 242.5], ['2026-12-06', 322.5], ['2026-12-12', 167.5], ['2026-12-13', 480]].map(([data, ganho]) => ({ mot: 'a', data, ganho }));

await T('previsão segue os dias em que o motorista trabalha', () => {
  // feito 1212,50 + dois sábados (média 205) + dois domingos (média 401,25)
  assert.equal(CALC.projetarMes(fds, '2026-12-17'), 2425);
});
await T('quem saiu da equipe não entra nos dias que faltam', () => assert.equal(CALC.projetarMes(fds, '2026-12-17', ['a']), 1212.5));
await T('etapas da meta: vermelho, amarelo, azul e verde só quando bate', () => assert.deepEqual([0, 0.33, 1 / 3, 0.66, 2 / 3, 0.9999, 1, 3, NaN, -1].map(CALC.faixaMeta), [1, 1, 2, 2, 3, 3, 4, 4, 1, 1]));
await T('sem uma semana de histórico não há previsão', () => assert.equal(CALC.projetarMes(fds.slice(0, 1), '2026-12-08'), null));
await T('motorista de fim de semana não é cobrado na quinta', () => {
  const datas = fds.map((x) => x.data);
  assert.equal(CALC.ausencia(datas, '2026-12-17').alerta, false);
  assert.equal(CALC.ausencia(datas, '2026-12-21').alerta, true); // faltou sábado 19 e domingo 20
});
await T('quem trabalha todo dia é cobrado ao faltar dois', () => {
  const datas = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
  assert.equal(CALC.ausencia(datas, '2026-12-16').alerta, false);
  assert.equal(CALC.ausencia(datas, '2026-12-17').alerta, true);
});
await T('resumo do dia não leva despesas', () => {
  const t = CALC.resumoTexto('2026-12-13', { ent: 192, fal: 7, par: 98, hr: 6.42, gan: 1480, dep: 99 }, 'João');
  assert.match(t, /Sucesso: 96,5%/); assert.match(t, /R\$ 1\.480,00/); assert.doesNotMatch(t, /99,00/);
});

const _t0 = Date.now(), _agora = Date.now; Date.now = () => Date.UTC(2026, 11, 17, 15) + (_agora() - _t0);
const TEAM = 'equipe.cloudflareaccess.com', AUD = 'aud', em = criarEmissor(TEAM, AUD);
globalThis.fetch = async () => new Response(JSON.stringify(em.jwks));
const env = { DB: novoD1(new URL('../schema.sql', import.meta.url).pathname), TEAM_DOMAIN: TEAM, POLICY_AUD: AUD, GESTOR_INICIAL: 'g@x.com' };
const call = async (email, method, path, body) => {
  _limpaLimite();
  const r = await handle(new Request('https://a.com' + comVersao(env.DB, method, path), { method, headers: { 'x-app': '1', 'cf-access-jwt-assertion': em.emitir(email) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { s: r.status, j: await r.json() };
};
await call('g@x.com', 'PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 2.5 }] });
const id = (await call('g@x.com', 'POST', '/api/usuarios', { email: 'm@x.com', motorista: true, emps: ['ea'] })).j.id;
const dia = (ent) => ({ rotas: [{ emp: 'ea', ent, fal: 1, ini: '08:00', fim: '12:00' }] });
const url = (d, de) => `/api/dias/${id}/${d}${de ? '?de=' + de : ''}`;
const datas = async () => (await call('g@x.com', 'GET', '/api/boot')).j.dias.map((d) => d.data);

await T('data inexistente é recusada', async () => {
  assert.equal((await call('g@x.com', 'PUT', url('2026-02-31'), dia(1))).j.erro, 'data_invalida');
});
await T('mudar a data move o dia numa transação', async () => {
  await call('g@x.com', 'PUT', url('2026-12-12'), dia(10));
  assert.equal((await call('g@x.com', 'PUT', url('2026-12-13', '2026-12-12'), dia(11))).s, 200);
  assert.deepEqual(await datas(), ['2026-12-13']);
});
await T('reenvio da mesma mudança não quebra', async () => {
  assert.equal((await call('g@x.com', 'PUT', url('2026-12-13', '2026-12-12'), dia(11))).s, 200);
  assert.deepEqual(await datas(), ['2026-12-13']);
});
await T('mudança recusada mantém o registro original', async () => {
  await call('g@x.com', 'PUT', url('2026-12-14'), dia(5));
  assert.equal((await call('g@x.com', 'PUT', url('2026-12-14', '2026-12-13'), dia(11))).j.erro, 'data_ocupada');
  assert.deepEqual(await datas(), ['2026-12-13', '2026-12-14']);
  // motorista não move um dia retroativo sem liberação
  assert.equal((await call('m@x.com', 'PUT', url('2026-12-17', '2026-12-13'), dia(11))).j.erro, 'retroativo');
  assert.deepEqual(await datas(), ['2026-12-13', '2026-12-14']);
});
console.log(`${ok} testes de ritmo passaram`);
