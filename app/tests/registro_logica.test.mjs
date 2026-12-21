// Regressão: lançar dia numa data já ocupada acrescenta rotas (sem alerta de "já existe"). Rode com esbuild no NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rl-')), 'rl.mjs');
await esbuild.build({ entryPoints: [path.join(src, 'registroLogica.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { diaExistente, mesclarRotas, travaSalvar } = await import(pathToFileURL(out));

const dia = { rotas: [{ nome: 'A', ent: 10 }, { nome: 'B', ent: 5 }] };
const regs = [{ data: '2026-12-10', mot: 'm1', dia }];
assert.equal(diaExistente(regs, 'm1', '2026-12-10'), dia);
assert.equal(diaExistente(regs, 'm1', '2026-12-09'), undefined);
assert.equal(diaExistente(regs, 'm2', '2026-12-10'), undefined);
assert.equal(diaExistente(regs, 'm1', null), undefined);
// mesclagem: antigas ficam (com i0), novas entram sem i0, nada se perde
const m = mesclarRotas(dia.rotas, [{ nome: 'C', ent: 7, i0: 0 }]);
assert.equal(m.length, 3);
assert.deepEqual(m.map((r) => r.nome), ['A', 'B', 'C']);
assert.deepEqual(m.map((r) => r.i0), [0, 1, undefined]);
assert.equal(dia.rotas[0].i0, undefined, 'não muta o original');
// sem dia existente: só as novas
assert.equal(mesclarRotas([], [{ nome: 'X' }]).length, 1);
// duplo toque
const t = travaSalvar();
assert.equal(t.entrar(), true); assert.equal(t.entrar(), false); assert.equal(t.ativa, true);
t.sair(); assert.equal(t.entrar(), true);
console.log('registro_logica: ok');

// ---- nomes automáticos ao somar rotas e versão do dia ----
{
  const R = await import(pathToFileURL(out));
  // existente "Rota B" no índice 0 + nova sem nome (índice 1): não pode repetir "Rota B"
  let r = R.mesclarComNomes([{ nome: 'Rota B' }], [{ nome: '' }, { nome: '' }]);
  assert.deepEqual(r.map((x) => x.nome), ['Rota B', 'Rota A', 'Rota C']);
  assert.deepEqual(r.map((x) => x.i0), [0, undefined, undefined]);
  // nome digitado igual a "Rota X" é respeitado e não é repetido pelas automáticas (sem diferenciar maiúsculas)
  r = R.mesclarComNomes([{ nome: 'rota a' }, { nome: '' }], [{ nome: '' }, { nome: ' Rota C ' }, { nome: '' }]);
  assert.deepEqual(r.map((x) => x.nome), ['rota a', 'Rota B', 'Rota D', 'Rota C', 'Rota E']);
  // antigas sem nome ganham a letra da posição; novas não duplicam
  r = R.mesclarComNomes([{ nome: '' }, { nome: '' }], [{ nome: '' }]);
  assert.deepEqual(r.map((x) => x.nome), ['Rota A', 'Rota B', 'Rota C']);
  // sem rotas existentes: A, B…
  assert.deepEqual(R.mesclarComNomes([], [{}, {}]).map((x) => x.nome), ['Rota A', 'Rota B']);
  // não muta os originais
  const ant = [{ nome: '' }]; R.mesclarComNomes(ant, [{}]); assert.equal(ant[0].nome, '');
  assert.equal(R.nomeLetra(0), 'Rota A'); assert.equal(R.nomeLetra(26), 'Rota AA');
  // versão do dia
  const regs = [{ mot: 'm1', data: '2026-12-10', v: '7' }];
  assert.equal(R.versaoDoDia([], regs, 'm1', '2026-12-10'), '7');
  assert.equal(R.versaoDoDia([], regs, 'm1', '2026-12-11'), '0', 'dia novo');
  const pend = [{ path: '/dias/m1/2026-12-10', v: '7' }, { path: '/dias/m1/2026-12-10', v: '8' }, { path: '/dias/m2/2026-12-10', v: '1' }];
  assert.equal(R.versaoDoDia(pend, regs, 'm1', '2026-12-10'), '8', 'o último envio na fila manda');
  assert.equal(R.versaoDoDia([{ path: '/dias/m1/2026-12-12?de=2026-12-10', v: '3' }], regs, 'm1', '2026-12-12'), '3');
}
console.log('registro_logica: nomes e versão ok');
