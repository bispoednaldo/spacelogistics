// Lembrete de lançar o dia (lembreteLogica.ts). Rodar: NODE_PATH=<pasta com esbuild>/node_modules node app/tests/lembrete.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
const esbuild = createRequire(import.meta.url)('esbuild');
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const o = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'le-')), 'l.mjs');
await esbuild.build({ entryPoints: [path.join(raiz, 'src/lembreteLogica.ts')], bundle: true, format: 'esm', platform: 'node', outfile: o, logLevel: 'error' });
const { datasLembrete, lerLembrete, HORAS } = await import(pathToFileURL(o));
const hoje = '2026-12-21', meioDia = Date.parse('2026-12-21T12:00:00-03:00'), sem = (k) => new Date(k + 'T12:00:00Z').getUTCDay(); // segunda-feira
const soma = (k, n) => new Date(Date.parse(k + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// sem histórico: segunda a sábado, 14 dias a partir de hoje
let L = datasLembrete([], hoje, '20:00', meioDia);
assert.equal(L.length, 12); assert.equal(L[0].data, hoje); assert.ok(L.every((x) => sem(x.data) !== 0)); assert.ok(L.at(-1).data <= soma(hoje, 13));
assert.equal(new Date(L[0].em).toISOString(), '2026-12-21T23:00:00.000Z', '20:00 de Brasília');
// histórico: só os dias da semana em que costuma trabalhar (sábado e domingo)
const fds = Array.from({ length: 42 }, (_, i) => soma(hoje, -1 - i)).filter((k) => [0, 6].includes(sem(k)));
L = datasLembrete(fds, hoje, '20:00', meioDia); assert.deepEqual([...new Set(L.map((x) => sem(x.data)))].sort(), [0, 6]); assert.equal(L.length, 4);
// dia já lançado (ou na fila) não avisa; excluído volta a avisar
assert.ok(!datasLembrete([hoje], hoje, '20:00', meioDia).some((x) => x.data === hoje));
assert.ok(datasLembrete([], hoje, '20:00', meioDia).some((x) => x.data === hoje));
// horário que já passou hoje: começa no próximo dia
L = datasLembrete([], hoje, '18:00', Date.parse('2026-12-21T18:00:10-03:00')); assert.equal(L[0].data, '2026-12-22');
// preferência guardada: valores estranhos voltam ao padrão, desligado
for (const t of [null, '', '{', '1', '{"on":"sim"}']) assert.deepEqual(lerLembrete(t), { on: false, hora: '20:00' });
assert.deepEqual(lerLembrete('{"on":true,"hora":"18:00"}'), { on: true, hora: '18:00' }); assert.equal(lerLembrete('{"on":true,"hora":"03:00"}').hora, '20:00'); assert.equal(HORAS.length, 5);

// app.config.js: sem o arquivo do Firebase, nada muda; com ele, só acrescenta
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-')); fs.copyFileSync(path.join(raiz, 'app.config.js'), path.join(pasta, 'app.config.js'));
const cfg = createRequire(import.meta.url)(path.join(pasta, 'app.config.js')), base = JSON.parse(fs.readFileSync(path.join(raiz, 'app.json'), 'utf8')).expo;
assert.deepEqual(cfg({ config: base }), base);
fs.writeFileSync(path.join(pasta, 'google-services.json'), '{}'); const c = cfg({ config: base });
assert.equal(c.extra.push, true); assert.equal(c.extra.apiUrl, base.extra.apiUrl); assert.equal(c.android.package, base.android.package); assert.equal(c.android.googleServicesFile, './google-services.json');
console.log('lembrete e configuração do Firebase OK');
