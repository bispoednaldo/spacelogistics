// "Quanto vou receber", quinzenas a pagar e conferência automática (calc.js, o mesmo no app, na web e no servidor)
import assert from 'node:assert/strict';
import CALC from '../public/lib/calc.js';
const it = (data, ger, mot = 'm') => ({ mot, data, ger, ent: ger });
const L = [it('2026-11-10', 9), it('2026-11-29', 300), it('2026-12-05', 200), it('2026-12-12', 100), it('2026-12-19', 500), it('2026-12-20', 50), it('2026-10-05', 999)];
let R = CALC.aReceber(L, [{ mes: '2026-11', q: 2, valor: 280, em: '2026-12-05 10:00:00' }], '2026-12-21');
assert.deepEqual([R.atual.mes, R.atual.q, R.atual.ini, R.atual.fim, R.atual.ger, R.atual.dias], ['2026-12', 2, '2026-12-16', '2026-12-31', 550, 2]);
assert.deepEqual(R.anteriores.map((x) => [x.mes, x.q, x.ger, x.pago, x.valor]), [['2026-12', 1, 300, false, null], ['2026-11', 2, 300, true, 280], ['2026-11', 1, 9, false, null]]);
assert.equal(R.total, 859, 'só o que não foi pago; outubro fica fora da janela');
assert.equal(CALC.aReceber([], [], '2026-01-03').atual.fim, '2026-01-15'); assert.equal(CALC.quinzenaDe('2028-02-20').fim, '2028-02-29');
R = CALC.aReceber([it('2025-12-20', 10)], [], '2026-01-03'); assert.deepEqual([R.anteriores[0].mes, R.anteriores[0].q, R.total], ['2025-12', 2, 10], 'virada de ano');
const P = CALC.aPagar([...L, it('2026-12-03', 70, 'n')], [{ mot: 'm', mes: '2026-12', q: 1, valor: null }], '2026-12-21');
assert.deepEqual(P.map((x) => [x.mot, x.mes, x.q, x.ger]), [['m', '2026-11', 1, 9], ['m', '2026-11', 2, 300], ['n', '2026-12', 1, 70]], 'a corrente não entra; paga não entra');
// conferência com os números reais que motivaram a regra
const d = (data, ent, fal, hr, o = {}) => ({ mot: 'm', data, dia: { ent, fal, hr, gan: ent * 2.5, rotas: [], ...o } });
const D = [d('2026-11-29', 120, 5, 5.17), d('2026-12-05', 97, 10, 7.33), d('2026-12-06', 129, 6, 7.5), d('2026-12-12', 67, 1, 1.7), d('2026-12-13', 192, 7, 6.42), d('2026-12-19', 174, 7, 7.58), d('2026-12-20', 126, 1, 8.47)];
let C = CALC.conferirDias(D); assert.deepEqual(C.map((x) => x.data), ['2026-12-12']); assert.match(C[0].motivos[0], /^39 pacotes por hora em 1h42min \(o habitual é 20\)$/);
const um = (x) => (CALC.conferirDias([x])[0] || { motivos: [] }).motivos.join('|');
assert.match(um(d('2026-12-01', 40, 0, 1.5)), /Só 1h30min de trabalho/); assert.match(um(d('2026-12-01', 40, 0, 0)), /Sem horário/); assert.match(um(d('2026-12-01', 200, 0, 15)), /Jornada de 15h00min/);
assert.match(um(d('2026-12-01', 60, 40, 8)), /40% de insucessos/); assert.match(um(d('2026-12-01', 60, 0, 8, { gan: 0 })), /Sem ganho/);
assert.match(um(d('2026-12-01', 90, 0, 8, { rotas: [{ ini: '13:00', fim: '17:00' }, { ini: '08:00', fim: '13:30' }] })), /sobrepostos/); assert.equal(um(d('2026-12-01', 90, 0, 8, { rotas: [{ ini: '22:00', fim: '02:00' }, { ini: '08:00', fim: '12:00' }] })), '');
console.log('quinzenas e conferência OK');
