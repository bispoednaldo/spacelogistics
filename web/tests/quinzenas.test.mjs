// "Quanto vou receber", quinzenas a pagar e conferência automática (calc.js, o mesmo no app, na web e no servidor)
import assert from 'node:assert/strict';
import CALC from '../public/lib/calc.js';
assert.equal(CALC.quinzenaDe('2028-02-20').fim, '2028-02-29');
// conferência com os números reais que motivaram a regra
const d = (data, ent, fal, hr, o = {}) => ({ mot: 'm', data, dia: { ent, fal, hr, gan: ent * 2.5, rotas: [], ...o } });
const D = [d('2026-11-29', 120, 5, 5.17), d('2026-12-05', 97, 10, 7.33), d('2026-12-06', 129, 6, 7.5), d('2026-12-12', 67, 1, 1.7), d('2026-12-13', 192, 7, 6.42), d('2026-12-19', 174, 7, 7.58), d('2026-12-20', 126, 1, 8.47)];
let C = CALC.conferirDias(D); assert.deepEqual(C.map((x) => x.data), ['2026-12-12']); assert.match(C[0].motivos[0], /^39 pacotes por hora em 1h42min \(o habitual é 20\)$/);
const um = (x) => (CALC.conferirDias([x])[0] || { motivos: [] }).motivos.join('|');
assert.match(um(d('2026-12-01', 40, 0, 1.5)), /Só 1h30min de trabalho/); assert.match(um(d('2026-12-01', 40, 0, 0)), /Sem horário/); assert.match(um(d('2026-12-01', 200, 0, 15)), /Jornada de 15h00min/);
assert.match(um(d('2026-12-01', 60, 40, 8)), /40% de insucessos/); assert.match(um(d('2026-12-01', 60, 0, 8, { gan: 0 })), /Sem ganho/);
assert.match(um(d('2026-12-01', 90, 0, 8, { rotas: [{ ini: '13:00', fim: '17:00' }, { ini: '08:00', fim: '13:30' }] })), /sobrepostos/); assert.equal(um(d('2026-12-01', 90, 0, 8, { rotas: [{ ini: '22:00', fim: '02:00' }, { ini: '08:00', fim: '12:00' }] })), '');
// ---- regra de pagamento de cada empresa: período do dia e data prevista
const per = (e, k) => { const x = CALC.periodo(e, k); return [x.ini, x.fim, x.prev].join(' '); };
const SEM = { pag: { t: 'sem', fecha: 6, dia: 5, mais: 0 } }, MES = { pag: { t: 'mes', fecha: 31, dia: 10 } }, QUI = { pg1: 5, pg2: 20 };
assert.equal(per(SEM, '2026-12-20'), '2026-12-20 2026-12-26 2027-01-01', 'domingo abre a semana'); assert.equal(per(SEM, '2026-12-26'), '2026-12-20 2026-12-26 2027-01-01', 'sábado fecha');
assert.equal(per({ pag: { t: 'sem', fecha: 0, dia: 3, mais: 1 } }, '2026-12-28'), '2026-12-28 2027-01-03 2027-01-13'); assert.equal(per({ pag: { t: 'sem', fecha: 5, dia: 5, mais: 0 } }, '2026-12-25'), '2026-12-19 2026-12-25 2027-01-01', 'mesmo dia da semana: na seguinte');
assert.equal(per(MES, '2026-12-31'), '2026-12-01 2026-12-31 2027-01-10'); assert.equal(per({ pag: { t: 'mes', fecha: 25, dia: 28 } }, '2026-12-26'), '2026-12-26 2027-01-25 2027-01-28'); assert.equal(per({ pag: { t: 'mes', fecha: 30, dia: 31 } }, '2027-02-15'), '2027-01-31 2027-02-28 2027-03-31');
assert.equal(per({ pag: { t: 'dias', cada: 10, ini: '2026-12-01', apos: 5 } }, '2026-11-30'), '2026-11-21 2026-11-30 2026-12-05', 'antes da data de referência também conta'); assert.equal(per({ pag: { t: 'dias', cada: 1, ini: '2027-01-01', apos: 0 } }, '2026-12-27'), '2026-12-27 2026-12-27 2026-12-27');
assert.deepEqual([per(QUI, '2026-12-03'), per(QUI, '2026-12-16'), per({ pg1: 20 }, '2026-12-01'), per({ pg2: 31 }, '2027-01-31'), per({}, '2026-12-01'), per(undefined, '2026-12-01')], ['2026-12-01 2026-12-15 2027-01-05', '2026-12-16 2026-12-31 2027-01-20', '2026-12-01 2026-12-15 2026-12-20', '2027-01-16 2027-01-31 2027-02-28', '2026-12-01 2026-12-15 ', '2026-12-01 2026-12-15 ']);
// todo dia cai em exatamente um período, sem buraco nem sobra, em qualquer regra
for (const e of [SEM, MES, QUI, { pag: { t: 'mes', fecha: 30, dia: 1 } }, { pag: { t: 'mes', fecha: 1, dia: 1 } }, { pag: { t: 'dias', cada: 14, ini: '2027-03-03', apos: 0 } }]) {
  let ant = null; for (let t = Date.UTC(2026, 10, 1, 12); t < Date.UTC(2028, 3, 1); t += 864e5) { const k = new Date(t).toISOString().slice(0, 10), p = CALC.periodo(e, k); assert.ok(p.ini <= k && k <= p.fim, JSON.stringify(e) + k); if (ant && ant.ini !== p.ini) assert.equal(Date.parse(p.ini) - Date.parse(ant.fim), 864e5, k); if (p.prev) assert.ok(p.prev >= p.fim); ant = p; }
}
assert.deepEqual([['2026-12-01', '2026-12-15'], ['2026-12-16', '2026-12-31'], ['2026-12-01', '2026-12-31'], ['2026-12-20', '2026-12-26'], ['2026-12-27', '2027-01-02'], ['2026-12-03', '2026-12-03']].map((x) => CALC.nomePeriodo(...x)), ['1ª quinzena de dezembro', '2ª quinzena de dezembro', 'mês de dezembro', '20 a 26/12', '27/12 a 02/01', '03/12']);
assert.deepEqual([SEM, MES, QUI, {}].map(CALC.descrevePagamento), ['semanal, sexta (fecha no sábado)', 'mensal, dia 10 (fecha no último dia do mês)', 'quinzenal, 1ª no dia 5 e 2ª no dia 20', '']);
assert.equal(CALC.exemploPagamento(MES, '2026-12-27'), 'De 01/12 a 31/12: pagamento em 10/01. De 01/01 a 31/01: pagamento em 10/02.'); assert.equal(CALC.exemploPagamento({}, '2026-12-27'), '');
// ---- pagamentos: um item por motorista, empresa e período
const EM = [{ id: 's', nome: 'Semanal', ...SEM }, { id: 'q', nome: 'Quinzenal', ...QUI }, { id: 'm', nome: 'Mensal', ...MES }];
const rt = (emp, ent, o = {}) => ({ emp, ent, un: 2, fx: 0, bex: 0, ...o }), dd = (data, rotas, bonL = [], mot = 'z') => ({ mot, data, dia: { rotas, bonL, gan: rotas.reduce((s, r) => s + r.ent * r.un + r.fx + r.bex, 0) + bonL.reduce((s, b) => s + b.v, 0) } });
const LL = [dd('2026-12-14', [rt('s', 10), rt('q', 20), rt('m', 30)], [{ e: 'q', v: 5 }]), dd('2026-12-20', [rt('s', 40, { fx: 3 })]), dd('2026-12-21', [rt('q', 50)])], HJ = '2026-12-27';
const res = (L) => L.map((g) => [g.emp, g.ini, g.ger, g.falta, g.aberto, g.pago, g.atraso].join(' '));
let W = CALC.pagamentos(LL, [], EM, HJ);
assert.deepEqual(res(W), ['s 2026-12-13 20 20 false false true', 's 2026-12-20 83 83 false false false', 'q 2026-12-01 45 45 false false false', 'm 2026-12-01 60 60 true false false', 'q 2026-12-16 100 100 true false false']);
assert.equal(W.reduce((a, g) => a + g.ger, 0), LL.reduce((a, x) => a + x.dia.gan, 0), 'a soma dos pagamentos é o ganho dos dias');
assert.deepEqual(W.map((g) => CALC.textoPrevisto(g, HJ)), ['Atrasado: era para 25/12', 'Previsto para 01/01', 'Previsto para 05/01', 'Previsto para 10/01', 'Previsto para 20/01']); assert.equal(CALC.textoPrevisto(W[0], HJ, true), 'Estava previsto para 25/12'); assert.equal(CALC.textoPrevisto(W[1], '2027-01-01'), 'Previsto para hoje');
// pendência só no dia de pagar: antes disso está a vencer; sem data cadastrada, vale o fim do período
const vc = (h) => CALC.pagamentos(LL, [], EM, h).filter((g) => g.vence).map((g) => g.emp + g.ini); assert.deepEqual([vc('2026-12-24'), vc('2026-12-25'), vc('2026-12-31'), vc('2027-01-01'), vc('2027-01-05')], [[], ['s2026-12-13'], ['s2026-12-13'], ['s2026-12-13', 's2026-12-20'], ['s2026-12-13', 's2026-12-20', 'q2026-12-01']]);
assert.deepEqual(['2026-12-15', '2026-12-16'].map((h) => CALC.pagamentos([dd('2026-12-14', [rt('x', 1)])], [], EM, h)[0].vence), [false, true]);
// baixa de uma empresa não mexe nas outras; baixa antiga da quinzena vale para todas
W = CALC.pagamentos(LL, CALC.juntaPagamentos([], [{ mot: 'z', emp: 's', ini: '2026-12-13', fim: '2026-12-19', valor: 18, em: 'E' }]), EM, HJ); assert.deepEqual(W.filter((g) => g.pago).map((g) => [g.emp, g.ini, g.em]), [['s', '2026-12-13', 'E']]);
W = CALC.pagamentos(LL, CALC.juntaPagamentos([{ mot: 'z', mes: '2026-12', q: 1, valor: null, em: 'E' }], []), EM, HJ); assert.deepEqual(W.filter((g) => g.pago).map((g) => g.emp + g.ini), ['s2026-12-13', 'q2026-12-01', 'm2026-12-01']); assert.equal(CALC.pagamentos(LL, CALC.juntaPagamentos([{ mot: 'outro', mes: '2026-12', q: 1 }], []), EM, HJ).filter((g) => g.pago).length, 0);
// a empresa mudou de quinzenal para mensal com a 1ª quinzena já paga: só o resto fica a pagar, e a baixa começa no primeiro dia que falta
const M2 = [dd('2026-11-10', [rt('m', 10)]), dd('2026-11-20', [rt('m', 25)])]; W = CALC.pagamentos(M2, CALC.juntaPagamentos([{ mot: 'z', mes: '2026-11', q: 1, em: 'E' }], []), EM, HJ); assert.deepEqual([W.length, W[0].ger, W[0].falta, W[0].baixas[0].ini, W[0].pago], [1, 70, 50, '2026-11-20', false]);
// empresa apagada mantém o nome da rota; período velho sai da lista; dia sem ganho e dia futuro não contam; total antigo que não bate com as rotas
W = CALC.pagamentos([dd('2026-12-14', [rt('x', 10, { en: 'Antiga' })]), dd('2026-09-27', [rt('q', 9)]), dd('2026-12-15', [rt('q', 0)]), dd('2026-12-30', [rt('q', 9)])], [], EM, HJ); assert.deepEqual(W.map((g) => [g.nome, g.prev]), [['Antiga', '']]); assert.equal(CALC.textoPrevisto(W[0], HJ), '');
assert.equal(CALC.pagamentos([{ mot: 'z', data: '2026-12-14', dia: { rotas: [rt('q', 10)], gan: 35 } }], [], EM, HJ)[0].ger, 35);
// situação de uma quinzena no fechamento
const S = (P) => { const x = CALC.situacao(LL, P, 'z', '2026-12-01', '2026-12-15'); return [x.estado, x.ger, x.pago, x.falta]; };
assert.deepEqual(S([]), ['nada', 125, 0, 125]); assert.deepEqual(S([{ mot: 'z', emp: 'q', ini: '2026-12-01', fim: '2026-12-15', valor: 40, em: 'E' }]), ['parte', 125, 40, 80]);
assert.deepEqual(S([{ mot: 'z', emp: 'q', ini: '2026-12-01', fim: '2026-12-15', valor: 40, em: 'E' }, { mot: 'z', emp: 's', ini: '2026-12-13', fim: '2026-12-19', valor: 1, em: 'F' }, { mot: 'z', emp: 'm', ini: '2026-12-01', fim: '2026-12-31', valor: 1, em: 'D' }]), ['pago', 125, 120, 0], 'valor informado só entra quando a baixa cabe inteira na quinzena');
assert.equal(CALC.situacao(LL, [], 'z', '2026-10-01', '2026-10-15').estado, '');
// ---- a baixa guarda o bruto da hora: o que entra depois continua a pagar, e completar não paga duas vezes
{ const P1 = [{ mot: 'z', emp: 's', ini: '2026-12-13', fim: '2026-12-19', valor: null, bruto: 20, em: 'E' }], D1 = [dd('2026-12-14', [rt('s', 10)])], D2 = [dd('2026-12-14', [rt('s', 10), rt('s', 5)])], um = (D, P) => CALC.pagamentos(D, P, EM, HJ)[0];
  let g = um(D1, P1); assert.deepEqual([g.pago, g.falta, g.valor, g.baixas], [true, 0, 20, []]);
  g = um(D2, P1); assert.deepEqual([g.pago, g.falta, g.valor, g.ger], [false, 10, 20, 30]); assert.deepEqual(CALC.itensBaixa(g), [{ mot: 'z', emp: 's', ini: '2026-12-13', fim: '2026-12-19', bruto: 30, mais: 10, antes: 20 }]);
  assert.deepEqual(CALC.itensBaixa(g, 7)[0].mais, 7); const st = CALC.situacao(D2, P1, 'z', '2026-12-01', '2026-12-15'); assert.deepEqual([st.estado, st.pago, st.falta], ['parte', 20, 10]);
  g = um(D2, [{ ...P1[0], bruto: 30 }]); assert.deepEqual([g.pago, g.valor], [true, 30]); g = um([dd('2026-12-14', [rt('s', 4)])], P1); assert.deepEqual([g.pago, g.falta, g.valor], [true, 0, 20], 'dia corrigido para menos: nada a pagar, e o recebido é o da baixa');
  // semana paga (700), empresa vira mensal, resto do mês pago por 2300: o motorista recebeu 3000, sem contar nada duas vezes
  const N = [dd('2026-11-10', [rt('m', 350)]), dd('2026-11-03', [rt('m', 600)]), dd('2026-11-25', [rt('m', 600)])], A = { mot: 'z', emp: 'm', ini: '2026-11-08', fim: '2026-11-14', valor: null, bruto: 700, em: '1' };
  g = um(N, [A]); assert.deepEqual([g.ger, g.falta], [3100, 2400]); const it = CALC.itensBaixa(g, 2300)[0]; assert.deepEqual([it.ini, it.fim, it.bruto, it.valor], ['2026-11-03', '2026-11-30', 2400, 2300]);
  g = um(N, CALC.juntaPagamentos([], [{ ...it, em: '2' }, A])); assert.deepEqual([g.pago, g.valor], [true, 3000]);
  // período com sobra e dias novos ao mesmo tempo: duas gravações que somam o valor digitado
  g = um([...N.slice(0, 1).map((x) => dd(x.data, [rt('m', 400)])), N[1]], [A]); const pr = CALC.itensBaixa(g, 1250); assert.deepEqual([g.falta, pr.length, pr.reduce((a, x) => a + (x.mais ?? x.valor), 0)], [1300, 2, 1250]);
  // dia pago passou para outra empresa: avisa; baixa que começa antes dos dias carregados não é julgada. Desconto (negativo) também pode ser baixado
  const Y = [dd('2026-12-14', [rt('q', 10)])]; assert.deepEqual(CALC.pagoAMais(Y, P1, '2026-10-01').map((x) => x.v), [20]); assert.equal(CALC.pagoAMais(Y, P1, '2026-12-14').length, 0); assert.equal(CALC.pagoAMais(D2, P1, '2026-10-01').length, 0);
  g = um([dd('2026-12-14', [rt('s', 0, { bex: -30 })])], []); assert.deepEqual(CALC.itensBaixa(g)[0].bruto, -30);
  // primeiros dias da baixa fora dos 90 dias: o que entrou nos outros continua aparecendo
  const V = [dd('2026-10-01', [rt('s', 150)]), dd('2026-10-30', [rt('s', 375)])], PV = [{ mot: 'z', emp: 's', ini: '2026-10-01', fim: '2026-10-31', valor: null, bruto: 1000, em: '1' }]; assert.equal(CALC.pagamentos(V, PV, EM, '2026-12-31')[0].falta, 50);
  // paga 45 dias depois: não some antes de vencer
  const TA = [{ id: 't', nome: 'T', pag: { t: 'dias', cada: 10, ini: '2026-10-01', apos: 45 } }]; assert.equal(CALC.pagamentos([dd('2026-10-12', [rt('t', 1)])], [], TA, '2026-12-27')[0].atraso, true); assert.equal(CALC.pagamentos([dd('2026-10-12', [rt('t', 1)])], [], TA, '2026-12-04')[0].atraso, false);
}
console.log('quinzenas e conferência OK');
