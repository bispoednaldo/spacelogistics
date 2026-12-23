// Lotes (pagamentos e pedidos) e notificações (navegador e FCM)
import assert from 'node:assert/strict';
import { webcrypto as wc } from 'node:crypto';
import { handle, _limpaLimite } from '../server/api.js';
import { cifrar, destinoWebOk } from '../server/avisos.js';
import { novoD1, comVersao } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';
const _t0 = Date.now(), _ag = Date.now; Date.now = () => Date.UTC(2026, 11, 20, 15) + (_ag() - _t0);
const TEAM = 'equipe.cloudflareaccess.com', em = criarEmissor(TEAM, 'aud');
let saidas = [], status = 201;
globalThis.fetch = async (u, o) => {
  u = String(u); if (u.includes('/certs')) return new Response(JSON.stringify(em.jwks));
  saidas.push({ u, o }); if (u.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'tk' });
  if (status === 'cai') throw new TypeError('fetch failed');
  return new Response(status === 201 ? '{}' : 'x', { status });
};
const DB = novoD1(new URL('../schema.sql', import.meta.url).pathname), env = { DB, TEAM_DOMAIN: TEAM, POLICY_AUD: 'aud', GESTOR_INICIAL: 'g@x.com' };
const call = async (e, m, p, b, ctx) => { const r = await handle(new Request('https://a.com' + comVersao(DB, m, p), { method: m, headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir(e) }, body: b ? JSON.stringify(b) : undefined }), env, ctx); return { s: r.status, j: await r.json() }; };
const g = (...a) => call('g@x.com', ...a), q1 = (s, ...a) => DB._db.prepare(s).get(...a);
let ok = 0; const T = async (n, f) => { _limpaLimite(); saidas = []; status = 201; await f(); ok++; console.log('✓', n); };
const b64u = (b) => Buffer.from(b).toString('base64url'), un = (s) => new Uint8Array(Buffer.from(s, 'base64url'));
const par = await wc.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const p256dh = b64u(await wc.subtle.exportKey('raw', par.publicKey)), auth = b64u(wc.getRandomValues(new Uint8Array(16)));
const hk = async (salt, k, info, n) => new Uint8Array(await wc.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: Buffer.from(info) }, await wc.subtle.importKey('raw', k, 'HKDF', false, ['deriveBits']), n * 8));
async function abrir(c) {
  c = new Uint8Array(c); const sal = c.slice(0, 16), n = c[20], as = c.slice(21, 21 + n), corpo = c.slice(21 + n);
  const seg = new Uint8Array(await wc.subtle.deriveBits({ name: 'ECDH', public: await wc.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, par.privateKey, 256));
  const ikm = await hk(un(auth), seg, Buffer.concat([Buffer.from('WebPush: info\0'), un(p256dh), as]), 32);
  const k = await wc.subtle.importKey('raw', await hk(sal, ikm, 'Content-Encoding: aes128gcm\0', 16), 'AES-GCM', false, ['decrypt']);
  const t = Buffer.from(await wc.subtle.decrypt({ name: 'AES-GCM', iv: await hk(sal, ikm, 'Content-Encoding: nonce\0', 12) }, k, corpo));
  assert.equal(t[t.length - 1], 2); return t.subarray(0, -1).toString();
}
const web = (n) => ({ tipo: 'web', destino: 'https://fcm.googleapis.com/fcm/send/' + n, p256dh, auth });

await g('GET', '/api/boot'); await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }] });
const id = {}; for (const n of ['ana', 'bia']) id[n] = (await g('POST', '/api/usuarios', { email: n + '@x.com', nome: n, motorista: true, emps: ['ea'] })).j.id;
await T('cifra do navegador abre com a chave do aparelho', async () => assert.equal(await abrir(await cifrar('olá, ação', p256dh, auth)), 'olá, ação'));
await T('só serviços de push conhecidos', async () => {
  for (const u of ['http://fcm.googleapis.com/x', 'https://a.com/x', 'https://fcm.googleapis.com.a.com/x', 'https://fcm.googleapis.com:8443/x', 'https://u@fcm.googleapis.com/x', 'https://127.0.0.1/', '']) assert.equal(destinoWebOk(u), false, u);
  for (const u of ['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-by3p.notify.windows.com/w/?token=a']) assert.equal(destinoWebOk(u), true, u);
});
await T('registro do aparelho: valida, troca de conta, limite de 10, só o dono apaga', async () => {
  assert.equal((await call('ana@x.com', 'POST', '/api/avisos', { ...web('a'), destino: 'https://a.com/x' })).j.erro, 'aparelho_invalido');
  assert.equal((await call('ana@x.com', 'POST', '/api/avisos', { ...web('a'), auth: 'xx' })).s, 400);
  for (let i = 0; i < 12; i++) assert.equal((await call('ana@x.com', 'POST', '/api/avisos', web('a' + i))).s, 200);
  assert.equal(q1('SELECT COUNT(*) c FROM aparelhos').c, 10); assert.ok(q1("SELECT 1 x FROM aparelhos WHERE destino LIKE '%a11'"));
  await call('bia@x.com', 'POST', '/api/avisos', web('a11')); assert.equal(q1("SELECT usuario_id u FROM aparelhos WHERE destino LIKE '%a11'").u, id.bia);
  await call('ana@x.com', 'DELETE', '/api/avisos', { destino: web('a11').destino }); assert.ok(q1("SELECT 1 x FROM aparelhos WHERE destino LIKE '%a11'"));
  DB._db.exec('DELETE FROM aparelhos'); await call('ana@x.com', 'POST', '/api/avisos', web('ana')); await g('POST', '/api/avisos', web('ges'));
  const r = (await g('GET', '/api/avisos')).j; assert.equal(un(r.chave).length, 65); assert.equal(r.aparelhos, 1); assert.equal(r.app, false); assert.equal((await g('GET', '/api/avisos')).j.chave, r.chave);
});
await T('pagamentos em lote: tudo ou nada, não repete, avisa cada motorista', async () => {
  const L = (b, e = 'g@x.com') => call(e, 'PUT', '/api/pagamentos/lote', { mes: '2026-12', q: 1, itens: [{ mot: id.ana, valor: 100.5 }, { mot: id.bia }], ...b });
  assert.equal((await L({}, 'ana@x.com')).j.erro, 'so_gestor'); assert.equal((await L({ mes: '2027-01' })).j.erro, 'mes_futuro'); assert.equal((await L({ q: 3 })).s, 400); assert.equal((await L({ itens: [] })).s, 400);
  assert.equal((await L({ itens: [{ mot: id.ana }, { mot: 'x' }] })).j.erro, 'motorista_inexistente'); assert.equal(q1('SELECT COUNT(*) c FROM pagamentos').c, 0);
  saidas = []; let r = await L({}); assert.equal(r.j.marcados, 2); assert.equal(r.j.pagamentos.find((x) => x.mot === id.ana).valor, 100.5); assert.equal(saidas.length, 1);
  assert.match(saidas[0].o.headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/); const m = JSON.parse(await abrir(saidas[0].o.body)); assert.equal(m.titulo, 'Quinzena paga'); assert.doesNotMatch(m.texto, /R\$|100/);
  assert.equal(q1("SELECT COUNT(*) c FROM auditoria WHERE acao='pagamento'").c, 2);
  saidas = []; r = await L({ itens: [{ mot: id.ana, valor: 9 }] }); assert.equal(r.j.marcados, 0); assert.equal(r.j.pagamentos.find((x) => x.mot === id.ana).valor, 100.5); assert.equal(saidas.length, 0);
});
await T('pedidos em lote: avisa o gestor ao pedir e o motorista ao responder', async () => {
  for (const d of ['2026-12-10', '2026-12-11']) { const r = await call('ana@x.com', 'POST', '/api/pedidos', { data: d, motivo: 'esqueci de lançar' }); assert.equal(r.s, 200, JSON.stringify(r.j)); }
  await call('bia@x.com', 'POST', '/api/pedidos', { data: '2026-12-10', motivo: 'esqueci de lançar' }); assert.equal(saidas.length, 3); assert.match(JSON.parse(await abrir(saidas[0].o.body)).texto, /ana pediu para editar o dia 10\/12/);
  const P = (await g('GET', '/api/boot')).j.pedidos.filter((p) => !p.status || p.status === 'aberto'); assert.equal(P.length, 3);
  assert.equal((await call('ana@x.com', 'POST', '/api/pedidos/lote', { ids: [P[0].id], acao: 'liberar' })).j.erro, 'so_gestor'); assert.equal((await g('POST', '/api/pedidos/lote', { ids: [P[0].id], acao: 'x' })).j.erro, 'acao_invalida'); assert.equal((await g('POST', '/api/pedidos/lote', { ids: ['nada'], acao: 'liberar' })).s, 404);
  const da = P.filter((p) => p.mot === id.ana).map((p) => p.id), db = P.filter((p) => p.mot === id.bia).map((p) => p.id); assert.equal(da.length, 2, JSON.stringify(P[0]));
  saidas = []; let r = await g('POST', '/api/pedidos/lote', { ids: da, acao: 'liberar' }); assert.equal(r.j.respondidos, 2); assert.equal(saidas.length, 1); assert.match(JSON.parse(await abrir(saidas[0].o.body)).texto, /os dias 10\/12, 11\/12/);
  assert.equal(q1('SELECT COUNT(*) c FROM liberacoes').c, 2);
  assert.equal((await g('POST', '/api/pedidos/lote', { ids: db, acao: 'recusar' })).s, 200); assert.equal(q1("SELECT status s FROM pedidos_liberacao WHERE id=?", db[0]).s, 'recusado'); assert.equal(q1('SELECT COUNT(*) c FROM liberacoes').c, 2);
});
await T('serviço de push fora do ar não derruba a ação; aparelho morto é removido', async () => {
  const P = (pago) => g('PUT', '/api/pagamentos', { mot: id.ana, mes: '2026-11', q: 2, pago });
  status = 'cai'; assert.equal((await P(true)).s, 200); await P(false); assert.ok(q1("SELECT 1 x FROM aparelhos WHERE destino LIKE '%/ana'"));
  status = 500; assert.equal((await P(true)).s, 200); await P(false); assert.ok(q1("SELECT 1 x FROM aparelhos WHERE destino LIKE '%/ana'"));
  status = 410; assert.equal((await P(true)).s, 200); assert.equal(q1("SELECT 1 x FROM aparelhos WHERE destino LIKE '%/ana'"), undefined);
});
await T('FCM: sem segredo não envia; com segredo assina e envia', async () => {
  const tk = 'abcDEF:123_' + 'x'.repeat(100); assert.equal((await call('bia@x.com', 'POST', '/api/avisos', { tipo: 'fcm', destino: tk })).s, 200);
  let r = await call('bia@x.com', 'POST', '/api/avisos/teste'); assert.equal(r.j.ok, false); assert.equal(saidas.length, 0);
  const rs = await wc.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await wc.subtle.exportKey('pkcs8', rs.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n';
  env.FCM_CONTA = JSON.stringify({ project_id: 'proj', client_email: 'a@b.c', private_key: pem });
  let fila = []; r = await call('bia@x.com', 'POST', '/api/avisos/teste', null, { waitUntil: (p) => fila.push(p) }); assert.equal(r.j.ok, true); assert.equal((await g('GET', '/api/avisos')).j.app, true);
  assert.equal(saidas[1].u, 'https://fcm.googleapis.com/v1/projects/proj/messages:send'); assert.equal(saidas[1].o.headers.authorization, 'Bearer tk');
  const m = JSON.parse(saidas[1].o.body).message; assert.equal(m.token, tk); assert.equal(m.android.notification.channel_id, 'avisos'); assert.equal(m.data.ir, 'inicio');
  assert.equal((await g('PUT', '/api/pagamentos', { mot: id.bia, mes: '2026-11', q: 1, pago: true })).s, 200);
  await call('g@x.com', 'PUT', '/api/pagamentos', { mot: id.bia, mes: '2026-11', q: 2, pago: true }, { waitUntil: (p) => fila.push(p) }); assert.equal(fila.length, 1); await Promise.all(fila);
  status = 404; await call('bia@x.com', 'POST', '/api/avisos/teste'); assert.equal(q1("SELECT COUNT(*) c FROM aparelhos WHERE tipo='fcm'").c, 0);
});
await T('liberar pela tela de liberações avisa quem tinha pedido aberto', async () => {
  DB._db.exec('DELETE FROM aparelhos'); await call('ana@x.com', 'POST', '/api/avisos', web('ana'));
  DB._db.prepare("INSERT INTO pedidos_liberacao (id,mot_id,data,motivo,status) VALUES ('px',?,'2026-12-03','',"+"'aberto')").run(id.ana);
  saidas = []; let r = await g('POST', '/api/liberacoes', { mot: '*', escopo: 'semana', data: '2026-12-03' }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(saidas.length, 1);
  assert.match(JSON.parse(await abrir(saidas[0].o.body)).texto, /Você já pode editar o dia 03\/12/);
  saidas = []; await g('POST', '/api/liberacoes', { mot: id.ana, escopo: 'dia', data: '2026-12-05' }); assert.equal(saidas.length, 0, 'sem pedido, sem aviso');
});
console.log(`\n${ok} testes de lotes e avisos OK`);
