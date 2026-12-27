// Rota em andamento e pendências do gestor (lógica pura). Rode com esbuild no NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-'));
const carrega = async (n) => { const o = path.join(dir, n + '.mjs'); await esbuild.build({ entryPoints: [path.join(src, n + '.ts')], bundle: true, format: 'esm', platform: 'node', outfile: o, logLevel: 'error' }); return import(pathToFileURL(o)); };
const R = await carrega('rotaAtual'), P = await carrega('pendencias');

// ---- rota (horário de Brasília)
const t0 = Date.parse('2026-12-22T02:30:00Z'); // 23:30 do dia 21 em Brasília
let r = R.iniciarRota(t0);
assert.deepEqual(r, { data: '2026-12-21', ini: '23:30' }); assert.equal(R.estadoRota(null), 'parada'); assert.equal(R.estadoRota(r), 'andamento');
assert.equal(R.minutosDe(r, t0 + 185 * 60e3), 185); assert.equal(R.minutosDe(r, t0 - 60e3), 0, 'relógio corrigido para trás não dá tempo negativo');
assert.equal(R.rotaLonga(r, t0 + 16 * 3600e3), false); assert.equal(R.rotaLonga(r, t0 + 16 * 3600e3 + 60e3), true);
r = R.encerrarRota(r, t0 + 60 * 60e3); assert.deepEqual(r, { data: '2026-12-21', ini: '23:30', fim: '00:30' }, 'passou da meia-noite: continua no dia do início'); assert.equal(R.estadoRota(r), 'encerrada');
assert.deepEqual(R.lerRota(JSON.stringify(r)), r);
for (const x of [null, '', '{', '1', '{"data":"x","ini":"08:00"}', '{"data":"2026-12-21","ini":"25:00"}']) assert.equal(R.lerRota(x), null);
assert.deepEqual(R.lerRota('{"data":"2026-12-21","ini":"08:00","fim":"x"}'), { data: '2026-12-21', ini: '08:00' });
assert.notEqual(R.chaveRota('u1'), R.chaveRota('u2'));

// ---- pendências
const dia = (mot, data, ent, hr, v = 'v1') => ({ mot, data, v, dia: { ent, fal: 1, hr, gan: ent * 2.5, rotas: [] } });
const regs = [dia('a', '2026-12-12', 67, 1.7), dia('a', '2026-12-05', 97, 7.33), dia('a', '2026-12-06', 129, 7.5), dia('a', '2026-12-13', 192, 9), dia('a', '2026-12-19', 174, 7.58), dia('a', '2026-12-20', 126, 8.47), dia('b', '2026-11-20', 50, 1), dia('b', '2026-11-21', 60, 6)];
const base = { registros: regs, pedidos: [{ id: 'p', mot: 'b', data: '2026-12-01', motivo: 'x', status: 'aberto' }, { id: 'q', mot: 'b', data: '2026-12-02', motivo: '', status: 'recusado' }], fechados: ['2026-11'], conferidos: [], usuarios: [{ id: 'a', nome: 'Ana', motorista: true, ativo: true }, { id: 'b', nome: 'Beto', motorista: true, ativo: true }, { id: 'g', nome: 'Gê', gestor: true, ativo: true }], pagamentos: [], desde: '2026-09-22', hoje: '2026-12-21' };
let p = P.montarPendencias(base);
assert.equal(p.pedidos.length, 1); assert.deepEqual(p.conferir.map((c) => [c.mot, c.data, c.v]), [['a', '2026-12-12', 'v1']], 'mês fechado fica fora');
assert.deepEqual(p.pagar.map((x) => [x.mot, x.mes, x.q]), [['b', '2026-11', 2], ['a', '2026-12', 1]]);
assert.deepEqual(p.semRegistro.map((x) => x.mot), ['b']); assert.equal(p.total, 5); assert.equal(p.titulos[0], 'Beto · pedido de liberação de 01/12'); assert.equal(p.titulos[2], 'Beto · 2ª quinzena de novembro a pagar');
{ // a data de pagamento da empresa já passou: o título avisa
  const e = (pg2) => P.montarPendencias({ ...base, registros: regs.map((x) => ({ ...x, dia: { ...x.dia, rotas: [{ emp: 'e', ent: x.dia.ent, un: 2.5 }] } })), empresas: [{ id: 'e', nome: 'E', pg1: 5, pg2 }] }).titulos.filter((t) => /quinzena/.test(t));
  assert.deepEqual(e(20), ['Beto · 2ª quinzena de novembro em atraso', 'Ana · 1ª quinzena de dezembro a pagar']); assert.equal(e(21)[0], 'Beto · 2ª quinzena de novembro a pagar', 'vence hoje ainda não é atraso');
}
assert.equal(P.montarPendencias({ ...base, conferidos: [{ mot: 'a', data: '2026-12-12', v: 'v1' }] }).conferir.length, 0);
assert.equal(P.montarPendencias({ ...base, conferidos: [{ mot: 'a', data: '2026-12-12', v: 'v0' }] }).conferir.length, 1, 'versão antiga não vale');
assert.equal(P.montarPendencias({ ...base, registros: regs.map((x) => ({ ...x, v: undefined })) }).conferir.length, 0, 'dia na fila espera o envio');
assert.equal(P.montarPendencias({ ...base, desde: '2026-12-13' }).conferir.length, 0);
assert.equal(P.montarPendencias({ ...base, registros: [], pedidos: [], usuarios: [] }).total, 0);
console.log('rota e pendências: ok');
