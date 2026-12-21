import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const pub = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const html = pub('oauth-retorno.html'), js = pub('oauth-retorno.js');
const pacote = JSON.parse(fs.readFileSync(new URL('../../app/app.json', import.meta.url), 'utf8')).expo.android.package;

function abrir(query) {
  const abertos = [], logs = [];
  const dom = new JSDOM(html.replace('<script src="oauth-retorno.js"></script>', ''), { runScripts: 'outside-only', url: 'https://spacelogistics.pages.dev/oauth-retorno' + query });
  const w = dom.window;
  w.__oauthIr = (u) => abertos.push(u);
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) w.console[k] = (...a) => logs.push(a.join(' '));
  w.eval(js);
  return { w, d: w.document, abertos, logs };
}
const txt = (d) => d.body.textContent;

// montagem do link, com gesto (botão) e tentativa automática
{
  const { d, abertos } = abrir('?code=abc.DEF_123~x-y&state=st-1&extra=zzz&foo=bar');
  const app = 'gestaoentregas://oauth?code=abc.DEF_123~x-y&state=st-1';
  assert.deepEqual(abertos, [app], 'abre automaticamente, só code e state');
  assert.equal(d.getElementById('or-voltar').getAttribute('href'), app);
  assert.equal(d.getElementById('or-voltar').textContent, 'Voltar ao app');
  assert.equal(d.getElementById('or-android').getAttribute('href'), `intent://oauth?code=abc.DEF_123~x-y&state=st-1#Intent;scheme=gestaoentregas;package=${pacote};end`);
  assert.equal(d.getElementById('or-acoes').hidden, false);
  assert.match(txt(d), /Se nada acontecer, toque em Voltar ao app\./);
  assert.ok(!txt(d).includes('abc.DEF'), 'o código não aparece na tela');
  assert.ok(!app.includes('extra'));
}
// erro do provedor repassado (codificado)
{
  const { d, abertos } = abrir('?error=access_denied&error_description=' + encodeURIComponent('negado & fechado') + '&state=s1');
  assert.equal(abertos[0], 'gestaoentregas://oauth?state=s1&error=access_denied&error_description=negado%20%26%20fechado');
  assert.equal(d.getElementById('or-acoes').hidden, false);
}
// parâmetros inválidos: nada é aberto
for (const q of ['', '?foo=1', '?state=s1', '?code=' + 'a'.repeat(2049) + '&state=s', '?code=ab%20cd&state=s', '?code=abc&state=s%26x=1', '?code=a%0Ab&state=s', '?code=abc&state=' + 'b'.repeat(2049), '?code=&state=s']) {
  const { d, abertos } = abrir(q);
  assert.deepEqual(abertos, [], 'não abre com ' + q.slice(0, 30));
  assert.equal(d.getElementById('or-acoes').hidden, true);
  assert.match(txt(d), /Link inválido, volte ao app e tente entrar de novo\./);
  assert.equal(d.getElementById('or-voltar').getAttribute('href'), '#');
}
// código válido com + / = e % (vindo codificado ou não): aceito e repassado codificado
{
  const { abertos } = abrir('?code=ab+cd/ef==&state=s%2Bt');
  assert.deepEqual(abertos, ['gestaoentregas://oauth?code=ab%2Bcd%2Fef%3D%3D&state=s%2Bt'], '"+" no código não vira espaço');
  assert.deepEqual(abrir('?code=a%2Bb%2Fc%3D&state=x').abertos, ['gestaoentregas://oauth?code=a%2Bb%2Fc%3D&state=x']);
  assert.deepEqual(abrir('?code=a%25b&state=x').abertos, ['gestaoentregas://oauth?code=a%25b&state=x'], '% literal');
  assert.equal(abrir('?code=4%2F0AbC-d_e.f~g&state=x').abertos.length, 1);
}
// continuam rejeitados: controle, espaço, < > " ' e outros símbolos
for (const c of ['a%20b', 'a%09b', 'a%00b', 'a%7Fb', 'a%3Cb', 'a%3Eb', 'a%22b', 'a%27b', 'a%26b', 'a%3Bb', 'a%5Cb', 'a%0D%0Ab', '%3Cscript%3E', 'a%C3%A9b']) {
  const { abertos, d } = abrir('?code=' + c + '&state=s'); assert.deepEqual(abertos, [], 'rejeita code=' + c); assert.equal(d.getElementById('or-acoes').hidden, true);
  assert.deepEqual(abrir('?code=ok&state=' + c).abertos, [], 'rejeita state=' + c);
}
assert.equal(abrir('?code=' + '%2B'.repeat(2048) + '&state=s').abertos.length, 1, '2048 caracteres decodificados: no limite');
assert.deepEqual(abrir('?code=' + '%2B'.repeat(2049) + '&state=s').abertos, [], '2049: acima do limite');
// limite exato aceito
// code/state somem da barra de endereço (e do histórico) logo depois de lidos
{
  const { w, abertos } = abrir('?code=SEGREDO123&state=s9&x=1#frag');
  assert.equal(abertos.length, 1); assert.equal(w.location.search, ''); assert.ok(!w.location.href.includes('SEGREDO123') && !w.location.href.includes('s9'), w.location.href); assert.equal(w.location.pathname, '/oauth-retorno');
  const e = abrir('?code=%3Cx%3E&state=s9'); assert.equal(e.w.location.search, '', 'também apaga quando o link é inválido');
}
assert.equal(abrir('?code=' + 'a'.repeat(2048) + '&state=s').abertos.length, 1);

// sem vazamento: console, storage, cookies, rede e fontes externas
{
  const { w, logs } = abrir('?code=SEGREDO123&state=s9');
  assert.equal(logs.length, 0, 'sem console');
  assert.equal(w.localStorage.length, 0); assert.equal(w.sessionStorage.length, 0); assert.equal(w.document.cookie, '');
  assert.ok(!w.document.title.includes('SEGREDO'));
}
assert.ok(!/localStorage|sessionStorage|console\.|document\.cookie|fetch\(|XMLHttp|sendBeacon|indexedDB/.test(js), 'script não grava nem envia nada');
assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html) && !/<style|\son\w+=|style=/i.test(html), 'compatível com a CSP: sem script/estilo embutido');
assert.ok(!/https?:\/\//.test(html + js + pub('oauth-retorno.css')), 'sem dependência externa');
assert.match(html, /<meta name="referrer" content="no-referrer">/);
const hd = pub('_headers');
assert.match(hd, /\/oauth-retorno\*\n\s+! Referrer-Policy\n\s+Referrer-Policy: no-referrer\n\s+Cache-Control: no-store/);
// service worker deixa passar direto
assert.match(pub('sw.js'), /startsWith\('\/oauth-retorno'\)\)return/);
assert.ok(!/oauth-retorno/.test(pub('sw.js').match(/const FILES=\[[^\]]*\]/)[0]), 'fora do cache de instalação');
assert.match(pub('oauth-retorno.css'), /min-height:56px/);
console.log('oauth_retorno: ok');
