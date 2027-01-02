// Regressão: o PDF do Fechamento da quinzena traz o mês e a quinzena ESCOLHIDOS (nunca o atual).
// Roda com: node app/tests/quinzena_pdf.test.mjs  (precisa do esbuild; use NODE_PATH se não estiver instalado)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, '../src');

// módulos de interface/plataforma viram "stubs"; as contas (stats, format, relatorio, calc) são as reais
const stub = { name: 'stub', setup(b) {
  const ocos = /^(react|react-native|expo-.*|xlsx|\.\.\/ui|\.\.\/store|\.\.\/theme|\.\.\/arquivos|\.\.\/planilha)$/;
  b.onResolve({ filter: ocos }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'const p=new Proxy(function(){},{get:(t,k)=>k==="__esModule"?false:p,apply:()=>p});module.exports=p;', loader: 'js' }));
} };
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qz-')), 'rel.mjs');
await esbuild.build({ entryPoints: [path.join(src, 'screens/Relatorios.tsx')], bundle: true, format: 'esm', platform: 'node', outfile: out, plugins: [stub], logLevel: 'error', loader: { '.js': 'js' } });
const { calcRelatorio } = await import(pathToFileURL(out));
const out2 = out.replace('rel.mjs', 'html.mjs');
await esbuild.build({ entryPoints: [path.join(src, 'relatorio.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out2, logLevel: 'error' });
const { htmlRelatorio } = await import(pathToFileURL(out2));

// app simulado: dezembro (atual) ganho 111, novembro 2ª quinzena 222, novembro 1ª quinzena 7
const reg = (data, ger) => ({ mot: 'm1', data, dia: { ent: ger, fal: 0, gan: ger, dep: 0, hr: 4, par: 5, km: 10, desp: [], bonL: [], rotas: [{ emp: 'a', mot: 'm1', ent: ger, fal: 0, un: 1, par: 5, ini: '08:00', fim: '12:00', km: 10, hr: 4, fx: 0, nome: 'R1' }] } });
const app = {
  hoje: () => '2026-12-20', gestor: true, eu: { nome: 'Chefe', id: 'g' }, empresas: [{ id: 'a', nome: 'Alfa' }],
  boot: { usuarios: [{ id: 'm1', nome: 'Motorista Um', motorista: true, ativo: true }] },
  nome: (id) => (id === 'm1' ? 'Motorista Um' : id),
  registros: [reg('2026-12-05', 111), reg('2026-11-20', 222), reg('2026-11-05', 7), reg('2026-05-20', 333)].sort((a, b) => (a.data < b.data ? 1 : -1)),
};
const gera = (mes, qz) => { const rel = calcRelatorio(app, { mes, per: 'q', qz, esc: 'm', quem: 'm1' }); return { rel, html: htmlRelatorio({ ...rel.dadosPdf(), status: 'x' }) }; };
let n = 0; const T = (nome, f) => { f(); n++; console.log('✓', nome); };

T('novembro 2ª quinzena: faixa, total e nome do arquivo são de novembro (não de dezembro)', () => {
  const { rel, html } = gera('2026-11', 'q2');
  assert.equal(rel.faixa, '16/11/2026 a 30/11/2026'); assert.equal(rel.x.ger, 222); assert.equal(rel.at.L.length, 1);
  assert.match(rel.arquivo, /^spacelogistics-quinzenal-2-2026-11-motorista-motorista-um$/);
  assert.ok(html.includes('16/11/2026 a 30/11/2026')); assert.ok(html.includes('R$') && /222,00/.test(html)); assert.ok(!/12\/2026/.test(html.replace(/gerado em [\d/]+/, '')), 'sem datas de dezembro no PDF');
  assert.ok(!/111,00/.test(html), 'valor de dezembro não aparece');
});
T('novembro 1ª quinzena e dezembro 1ª quinzena não se misturam', () => {
  assert.equal(gera('2026-11', 'q1').rel.x.ger, 7); assert.equal(gera('2026-11', 'q1').rel.faixa, '01/11/2026 a 15/11/2026');
  const d = gera('2026-12', 'q1'); assert.equal(d.rel.x.ger, 111); assert.match(d.rel.arquivo, /2026-12/);
});
T('mês antigo (fora dos 90 dias), já carregado: sai o mês pedido', () => {
  const { rel } = gera('2026-05', 'q2'); assert.equal(rel.faixa, '16/05/2026 a 31/05/2026'); assert.equal(rel.x.ger, 333);
});
T('mês ainda não carregado não cai em outro período: sai vazio, com a faixa do mês pedido', () => {
  const { rel } = gera('2026-04', 'q1'); assert.equal(rel.vazio, true); assert.equal(rel.faixa, '01/04/2026 a 15/04/2026'); assert.equal(rel.x.ger, 0);
});
T('PDF: seta de variação é ícone (não símbolo digitado) e horas em duração; o total bate com as linhas', () => {
  const { html, rel } = gera('2026-11', 'q2'); assert.ok(!/[▲▼]/.test(html)); assert.match(html, /<em class="up"><svg/); assert.match(html, /4h00min/);
  assert.ok(rel.paraCopiar[0].includes('Horas (decimal)')); assert.ok(rel.paraCopiar[1].includes('4,00'));
});
T('coluna Bônus logo depois de Ganho, para gestor e motorista; por empresa soma certo; total e nota', () => {
  const R = (emp, ent, bex) => ({ emp, mot: 'm1', ent, fal: 1, un: 2, fx: 5, bex, hr: 2, par: 1, km: 0, ini: '08:00', fim: '10:00', nome: '' });
  const dia = { ent: 30, fal: 2, gan: 30 * 2 + 10 + 7 + 12, dep: 9, hr: 4, par: 2, km: 0, bon: 12, bex: 7, bonE: { a: 12 }, bonL: [{ e: 'a', m: 'm1', v: 12 }], desp: [{ cat: 'X', val: 9 }], rotas: [R('a', 10, 7), R('b', 20, 0)] };
  const A = { ...app, empresas: [{ id: 'a', nome: 'Alfa' }, { id: 'b', nome: 'Beta' }], eu: { id: 'm1', nome: 'Motorista Um' }, registros: [{ mot: 'm1', data: '2026-12-05', dia }] };
  for (const gestor of [true, false]) {
    const d = calcRelatorio({ ...A, gestor }, { mes: '2026-12', per: 'q', qz: 'q1', esc: gestor ? 'm' : 'g', quem: 'm1' }), t = d.dadosPdf().tabelas[0], i = t.cab.indexOf('Bônus');
    assert.equal(t.cab[i - 1], 'Ganho'); assert.deepEqual(t.linhas.map((l) => [l[1], l[i - 1], l[i]]), [['Alfa', '25,00', '19,00'], ['Beta', '45,00', '0,00']]); assert.deepEqual([t.total[i - 1], t.total[i]], ['70,00', '19,00']);
    assert.ok(t.linhas.every((l) => l.length === t.cab.length) && t.total.length === t.cab.length); if (!gestor) { assert.deepEqual(t.cab.slice(i + 1), ['Despesas', 'Líquido']); assert.equal(t.total.at(-1), '80,00'); }
    assert.ok(d.paraCopiar[0].includes('Bônus')); const pe = d.dadosPdf().tabelas.find((x) => x.titulo === 'Por empresa'); assert.equal(pe.cab.at(-1), 'Bônus'); assert.match(pe.linhas[0].at(-1) + pe.linhas[1].at(-1), /19,00/);
    assert.match(d.dadosPdf().nota, /sem o bônus/);
    const I = d.dadosPdf().indicadores; assert.deepEqual(I.map((b) => b[0]), [gestor ? 'De onde vem o ganho total' : 'De onde vem o líquido', 'Trabalho no período', 'Médias']);
    assert.deepEqual(I[0][1].map((c) => c[0]), ['Ganho sem bônus', 'Bônus', ...(gestor ? [] : ['Ganho total com bônus', 'Despesas'])]); assert.deepEqual(I[1][1].map((c) => c[0]), ['Dias trabalhados', 'Horas trabalhadas', 'Pacotes entregues', 'Insucessos']);
  }
});
console.log(`\n${n} testes do PDF do fechamento (app) OK`);
