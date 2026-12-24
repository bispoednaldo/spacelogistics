// Animação de abertura: a rota do foguete e as curvas de tempo. Rode com esbuild no NODE_PATH.
import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const esbuild = createRequire(import.meta.url)('esbuild');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ab-')), 'a.mjs');
await esbuild.build({ entryPoints: [path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/aberturaLogica.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const A = await import(pathToFileURL(out));
// a rota é contínua (sem saltos de posição nem de direção) e termina ao lado do pino
let ant = A.ponto(0);
for (let d = 0.5; d <= A.TOTAL; d += 0.5) { const p = A.ponto(d); assert.ok(Math.hypot(p.x - ant.x, p.y - ant.y) < 0.65, 'salto em ' + d); assert.ok(Math.abs(p.giro - ant.giro) < 4, 'giro brusco em ' + d); ant = p; }
assert.ok(Math.hypot(ant.x - A.PINO.x, ant.y - A.PINO.y) < 4);
// toda curva cobre de 0 a 1, em ordem, e começa e termina igual (a volta não dá tranco)
const val = (c, t) => { const i = c.inputRange.findIndex((x) => x >= t), a = Math.max(0, i - 1); const d = c.inputRange[i] - c.inputRange[a]; return d ? c.outputRange[a] + (c.outputRange[i] - c.outputRange[a]) * (t - c.inputRange[a]) / d : c.outputRange[i]; };
const C = { ...A.foguete, cheio: A.cheio, pino: A.pino, ondaO: A.onda.opaca, chama: A.chama, verde: A.verde };
for (const [n, c] of [...Object.entries(C), ...A.luz.map((c, i) => ['luz' + i, c])]) { assert.equal(c.inputRange.length, c.outputRange.length); c.inputRange.forEach((x, i, L) => assert.ok(!i || x >= L[i - 1], `${n}: tempo volta em ${i}`)); assert.equal(c.inputRange[0], 0); assert.equal(c.inputRange.at(-1), 1); }
for (const [n, c] of Object.entries(C)) assert.equal(c.outputRange[0], c.outputRange.at(-1), n + ' recomeça do mesmo ponto');
// primeiro quadro = logo parado da tela do Android; o foguete só troca de lugar invisível
assert.deepEqual([val(A.foguete.x, 0), val(A.foguete.y, 0), val(A.foguete.giro, 0), val(A.foguete.escala, 0), val(A.cheio, 0)], [32, 68, 45, 1, 1]);
for (let t = A.T.some; t <= A.T.volta; t += 0.005) assert.ok(Math.abs(val(A.foguete.escala, t)) < 1e-9);
// quando o S inteiro acende, as três faixas já estão acesas
A.luz.forEach((c, i) => assert.equal(val(c, A.T.chega + 0.0101), i === 1 ? 0 : 100));
// chama: apagada no logo parado, acesa em todo o voo, apagada ao entrar no ponto
assert.equal(val(A.chama, 0), 0); assert.equal(val(A.chama, A.T.some), 0); for (let t = A.T.rota; t < A.T.chega; t += 0.005) assert.ok(val(A.chama, t) >= 0.6, 'chama apagou no voo em ' + t);
// ponto: laranja na partida e no voo; verde na entrega, e visto antes de o app abrir
for (const t of [0, A.T.rota, A.T.chega, 1]) assert.equal(val(A.verde, t), 0); const min = A.MINIMO / A.CICLO; assert.equal(val(A.verde, min), 1); assert.ok((min - A.T.some - 0.015) * A.CICLO >= 250);
assert.ok(A.MINIMO <= 1600, 'a abertura não segura o app por mais de 1,6 s');
console.log('abertura: ok');
