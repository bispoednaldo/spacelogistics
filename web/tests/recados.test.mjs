// Mensagens do gestor para os motoristas
import assert from 'node:assert/strict';
import { handle, _limpaLimite, _manutencao } from '../server/api.js';
import { novoD1, comVersao } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';
let ok = 0; const T = async (n, f) => { _limpaLimite(); await f(); ok++; console.log('✓', n); };
const TEAM = 'equipe.cloudflareaccess.com', em = criarEmissor(TEAM, 'aud'); let push = [];
globalThis.fetch = async (u) => { u = String(u); if (u.includes('/certs')) return Response.json(em.jwks); push.push(u); return new Response('', { status: 201 }); };
const DB = novoD1(new URL('../schema.sql', import.meta.url).pathname), env = { DB, TEAM_DOMAIN: TEAM, POLICY_AUD: 'aud', GESTOR_INICIAL: 'g@x.com' };
const call = async (e, m, p, b) => { const r = await handle(new Request('https://a.com' + comVersao(DB, m, p), { method: m, headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir(e) }, body: b ? JSON.stringify(b) : undefined }), env); return { s: r.status, j: await r.json() }; };
const g = (...a) => call('g@x.com', ...a), q1 = (s, ...a) => DB._db.prepare(s).get(...a);
await g('GET', '/api/boot'); await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 4 }] });
const id = {}; for (const n of ['ana', 'bia', 'fora']) id[n] = (await g('POST', '/api/usuarios', { email: n + '@x.com', nome: n, motorista: true, emps: ['ea'] })).j.id;
DB._db.prepare('UPDATE usuarios SET ativo=0 WHERE id=?').run(id.fora);
const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
await call('ana@x.com', 'POST', '/api/avisos', { tipo: 'web', destino: 'https://fcm.googleapis.com/a', p256dh: Buffer.from(await crypto.subtle.exportKey('raw', par.publicKey)).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') });
const L = 'lote-00001', envia = (o, e = 'g@x.com') => call(e, 'POST', '/api/recados', { id: L, para: [id.ana, id.bia], texto: 'Amanhã a coleta é às 7h.', ...o });
await T('valida: só gestor, texto, destinatários', async () => {
  assert.equal((await envia({}, 'ana@x.com')).j.erro, 'so_gestor'); assert.equal((await envia({ texto: '  \n ' })).j.erro, 'recado_texto'); assert.equal((await envia({ texto: 'x'.repeat(301) })).j.erro, 'recado_texto'); assert.equal((await envia({ texto: 5 })).s, 400);
  assert.equal((await envia({ para: [] })).j.erro, 'recado_destino'); assert.equal((await envia({ para: [id.ana, 'x'] })).j.erro, 'motorista_inexistente'); assert.equal((await envia({ para: [id.fora] })).j.erro, 'motorista_inexistente'); assert.equal((await envia({ id: 'x' })).j.erro, 'recado_invalido');
  assert.equal(q1('SELECT COUNT(*) c FROM recados').c, 0);
});
await T('envia, diz quem não recebeu a notificação, não duplica no reenvio', async () => {
  let r = await envia(); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.deepEqual(r.j.semAviso, [id.bia]); assert.equal(push.length, 1); assert.equal(r.j.recadosEnviados[0].para.length, 2);
  r = await envia(); assert.equal(r.j.repetido, true); assert.equal(push.length, 1); assert.equal(q1('SELECT COUNT(*) c FROM recados').c, 2); assert.equal(q1("SELECT COUNT(*) c FROM auditoria WHERE acao='recado'").c, 2);
});
await T('cada motorista vê só o seu; leitura aparece para o gestor; só o destinatário marca', async () => {
  let b = (await call('ana@x.com', 'GET', '/api/boot')).j; assert.equal(b.recados[0].texto, 'Amanhã a coleta é às 7h.'); assert.equal(b.recados[0].lido, null); assert.equal(b.recadosEnviados, undefined); assert.ok(b.recados[0].de);
  await envia({ id: 'lote-00002', para: [id.bia], texto: 'Só para a Bia' }); assert.equal((await call('ana@x.com', 'GET', '/api/boot')).j.recados.length, 1);
  assert.equal((await call('ana@x.com', 'PUT', '/api/recados/lote-00002/lido')).s, 404); assert.equal((await call('ana@x.com', 'PUT', `/api/recados/${L}/lido`)).s, 200);
  const e = (await g('GET', '/api/boot')).j.recadosEnviados.find((x) => x.id === L); assert.deepEqual(e.para.map((p) => [p.mot, !!p.lido]).sort(), [[id.ana, true], [id.bia, false]].sort());
});
await T('apagar tira de todos; excluir usuário e tempo limpam', async () => {
  assert.equal((await call('ana@x.com', 'DELETE', `/api/recados/${L}`)).j.erro, 'so_gestor'); assert.equal((await g('DELETE', `/api/recados/${L}`)).j.recadosEnviados.length, 1); assert.equal((await call('ana@x.com', 'GET', '/api/boot')).j.recados.length, 0);
  DB._db.exec("UPDATE recados SET em=datetime('now','-91 day')"); assert.equal((await call('bia@x.com', 'GET', '/api/boot')).j.recados.length, 0); await _manutencao(env); assert.equal(q1('SELECT COUNT(*) c FROM recados').c, 0);
});
console.log(`\n${ok} testes de mensagens OK`);
