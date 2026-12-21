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
