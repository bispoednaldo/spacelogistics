// Web e app usam as mesmas cores: compara web/public/app.css com app/src/theme.ts.
import fs from 'node:fs'; import assert from 'node:assert/strict';
const ler = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const css = ler('../public/app.css'), ts = ler('../../app/src/theme.ts');
const vars = re => Object.fromEntries([...css.match(re)[1].matchAll(/--([\w-]+):(#[0-9a-fA-F]{3,8})\b/g)].map(m => [m[1], m[2].toLowerCase()]));
const obj = re => Object.fromEntries([...ts.match(re)[1].matchAll(/(\w+): '(#[0-9a-fA-F]{6})'/g)].map(m => [m[1], m[2].toLowerCase()]));
const cheio = h => (h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h);
const claro = vars(/:root\{([^}]*)\}/), escuro = { ...claro, ...vars(/:root\[data-tema=escuro\]\{([^}]*)\}/) };
const PARES = { bg: 'bg', card: 'card', tx: 'tx', mut: 'mut', line: 'bd', ctl: 'bdi', btn: 'acb', hero: 'hero', act: 'act', track: 'trk', seg: 'seg', okBg: 'okbg', errBg: 'errbg', ok: 'barra' };
const dif = [];
for (const [nome, web, app] of [['claro', claro, obj(/const claro = \{([\s\S]*?)\};/)], ['escuro', escuro, obj(/const noturno[^=]*= \{([\s\S]*?)\};/)]])
  for (const [a, w] of Object.entries(PARES)) if (cheio(web[w]) !== app[a]) dif.push(`${nome}: app.${a}=${app[a]} web --${w}=${web[w]}`);
assert.deepEqual(dif, [], 'cores diferentes entre web e app:\n' + dif.join('\n'));
console.log('tokens web = app OK');
