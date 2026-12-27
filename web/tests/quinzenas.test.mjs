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
// data do pagamento: primeira vez que o dia aparece depois do fim da quinzena
const dp = CALC.dataPagamento;
assert.deepEqual([dp('2026-12', 1, 5), dp('2026-12', 2, 20), dp('2026-12', 1, 20), dp('2026-12', 1, 15), dp('2026-12', 1, 16)], ['2027-01-05', '2027-01-20', '2026-12-20', '2027-01-15', '2026-12-16'], 'virada de ano e mesmo mês');
assert.deepEqual([dp('2027-01', 2, 31), dp('2028-01', 2, 30), dp('2026-11', 1, 31), dp('2026-12', 1, 0), dp('2026-12', 1, 32), dp('2026-12', 1, undefined)], ['2027-02-28', '2028-02-29', '2026-11-30', '', '', ''], 'mês curto e sem data');
const EM = [{ id: 'a', nome: 'Empresa A', pg1: 5, pg2: 20 }, { id: 'b', nome: 'Empresa B', pg1: 10, pg2: 25 }, { id: 'c', nome: 'Empresa C' }], rt = (emp, ent, un = 2, o = {}) => ({ emp, ent, un, fx: 0, bex: 0, ...o });
const dd = (data, rotas, bonL = []) => ({ data, dia: { rotas, bonL, gan: rotas.reduce((s, r) => s + r.ent * r.un + r.fx + r.bex, 0) + bonL.reduce((s, b) => s + b.v, 0) } });
const pv = (L, hoje, q = 1, mot) => CALC.previsaoPagamento(L, { mes: '2026-12', q }, EM, hoje, mot);
const so = [dd('2026-12-03', [rt('a', 100)]), dd('2026-12-20', [rt('b', 999)])]; // dia 20 é da outra quinzena
assert.deepEqual([pv(so, '2026-12-27').txt, pv(so, '2027-01-05').txt, pv(so, '2027-01-06').txt, pv(so, '2027-01-06', 1, true).txt], ['Previsto para 05/01', 'Previsto para hoje', 'Atrasado: era para 05/01', 'Estava previsto para 05/01']);
assert.deepEqual([pv(so, '2027-01-05').atraso, pv(so, '2027-01-06').atraso], [false, true]);
// duas empresas: cada valor na sua data; bônus e fixo contam; a soma é o ganho da quinzena
const dois = [dd('2026-12-03', [rt('a', 1000), rt('b', 50, 2, { fx: 20, bex: 5 })], [{ e: 'b', v: 30 }])]; let V = pv(dois, '2027-01-07');
assert.equal(V.txt, 'Empresa A: R$ 2.000,00 em 05/01 · Empresa B: R$ 155,00 em 10/01'); assert.equal(V.atraso, false, 'só atrasa depois da última data'); assert.equal(V.datas.reduce((s, x) => s + x.valor, 0), dois[0].dia.gan);
assert.match(pv(dois, '2027-01-11').txt, /^Atrasado\. Empresa A/); assert.equal(pv(dois, '2027-01-11').atraso, true);
V = pv([dd('2026-12-03', [rt('a', 10), rt('c', 10)])], '2027-02-01'); assert.equal(V.txt, 'Atrasado. Empresa A: R$ 20,00 em 05/01 · Empresa C: R$ 20,00, sem data'); assert.equal(V.atraso, true);
assert.equal(pv([dd('2026-12-03', [rt('c', 10)])], '2027-02-01').txt, '', 'nenhuma empresa com data: nada muda na tela'); assert.equal(pv([], '2027-02-01').txt, '');
assert.equal(pv([dd('2026-12-03', [rt('a', 10), rt('x', 10, 2, { en: 'Antiga' }), rt('y', 10, 2, { en: 'Antiga' })])], '2026-12-27').txt, 'Empresa A: R$ 20,00 em 05/01 · Antiga: R$ 40,00, sem data', 'empresa apagada mantém o nome da rota');
V = pv([{ data: '2026-12-03', dia: { rotas: [rt('a', 10)], gan: 35 } }], '2026-12-27'); assert.equal(V.datas[0].valor, 35, 'total antigo que não bate com as rotas');
assert.equal(CALC.exemploPagamento(5, 20, '2026-12-27'), 'De 1 a 15/12: pagamento em 05/01/2027. De 16 a 31/12: pagamento em 20/01/2027.'); assert.equal(CALC.exemploPagamento(0, 0, '2026-12-27'), '');
console.log('quinzenas e conferência OK');
