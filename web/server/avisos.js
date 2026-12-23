// Notificações: Web Push (navegador, direto do Cloudflare, sem serviço externo) e FCM (app Android, plano gratuito do Firebase).
// Falha de envio nunca derruba a ação que a gerou: o aviso é um extra, a informação continua no sistema.
const te = new TextEncoder();
const b64u = (b) => { let s = ''; new Uint8Array(b).forEach((c) => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deB64 = (s) => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
const junta = (...L) => { const o = new Uint8Array(L.reduce((a, x) => a + x.length, 0)); let i = 0; L.forEach((x) => { o.set(x, i); i += x.length; }); return o; };
const PRAZO = 5000, MAX_ENVIOS = 40;
export const MAX_APARELHOS = 10; // por usuário: passando disso, sai o mais antigo

/* chave VAPID: criada uma vez e guardada no próprio banco (só identifica este servidor para os navegadores) */
async function chaveVapid(env) {
  const ler = () => env.DB.prepare("SELECT valor FROM meta WHERE chave='vapid'").first();
  let r = await ler();
  if (!r) {
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    await env.DB.prepare("INSERT OR IGNORE INTO meta (chave,valor) VALUES ('vapid',?)").bind(JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey))).run();
    r = await ler(); // duas criações ao mesmo tempo: vale a que ficou no banco
  }
  const j = JSON.parse(r.valor);
  return { jwk: j, publica: b64u(junta(new Uint8Array([4]), deB64(j.x), deB64(j.y))) };
}
export const chavePublica = async (env) => (await chaveVapid(env)).publica;

const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)$/;
// só serviços de push conhecidos: o servidor nunca faz requisição a um endereço qualquer enviado pelo cliente
export function destinoWebOk(u) { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && !x.username && HOSTS.test(x.hostname) && u.length <= 1000; } catch { return false; } }
export const chaveOk = (s, n) => { try { return typeof s === 'string' && s.length < 200 && deB64(s).length === n; } catch { return false; } };
export const idAparelho = async (destino) => b64u(await crypto.subtle.digest('SHA-256', te.encode(destino))).slice(0, 32);

async function hkdf(salt, ikm, info, n) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
// conteúdo cifrado para o navegador (RFC 8291, aes128gcm)
export async function cifrar(texto, p256dh, auth) {
  const ua = deB64(p256dh), sal = crypto.getRandomValues(new Uint8Array(16));
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const pub = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const seg = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, par.privateKey, 256));
  const ikm = await hkdf(deB64(auth), seg, junta(te.encode('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(sal, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(sal, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, junta(te.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, as.length]), as, c);
}
const jwt = async (alg, cab, corpo, chave) => { const t = b64u(te.encode(JSON.stringify(cab))) + '.' + b64u(te.encode(JSON.stringify(corpo))); return t + '.' + b64u(await crypto.subtle.sign(alg, chave, te.encode(t))); };
const post = async (url, o) => { const c = new AbortController(), t = setTimeout(() => c.abort(), PRAZO); try { return await fetch(url, { method: 'POST', redirect: 'manual', signal: c.signal, ...o }); } finally { clearTimeout(t); } };

async function enviarWeb(env, d, msg) {
  const { jwk, publica } = await chaveVapid(env);
  const k = await crypto.subtle.importKey('jwk', { ...jwk, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const t = await jwt({ name: 'ECDSA', hash: 'SHA-256' }, { typ: 'JWT', alg: 'ES256' }, { aud: new URL(d.destino).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://github.com/bispoednaldo/spacelogistics' }, k);
  const r = await post(d.destino, { headers: { authorization: `vapid t=${t}, k=${publica}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'normal' }, body: await cifrar(JSON.stringify(msg), d.p256dh, d.auth) });
  return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'morto' : 'falha';
}

/* FCM: segredo FCM_CONTA = conteúdo do arquivo JSON da conta de serviço do Firebase. Sem ele, só o navegador recebe */
export function contaFcm(env) {
  try { const j = JSON.parse(env.FCM_CONTA || env.FIREBASE_CONTA || env.CONTA_FIREBASE || ''); return j.project_id && j.client_email && j.private_key ? j : null; } catch { return null; }
}
let tk = { v: '', ate: 0, de: '' };
async function tokenFcm(c) {
  if (tk.v && tk.de === c.client_email && tk.ate > Date.now()) return tk.v;
  const der = deB64(c.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')), i = Math.floor(Date.now() / 1000);
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const a = await jwt('RSASSA-PKCS1-v1_5', { alg: 'RS256', typ: 'JWT' }, { iss: c.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: i, exp: i + 3600 }, k);
  const r = await post('https://oauth2.googleapis.com/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + a });
  if (!r.ok) throw new Error('fcm_token_' + r.status);
  const j = await r.json(); tk = { v: j.access_token, ate: Date.now() + 50 * 60e3, de: c.client_email }; return tk.v;
}
async function enviarFcm(env, d, msg) {
  const c = contaFcm(env); if (!c) return 'falha';
  const r = await post(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(c.project_id)}/messages:send`, {
    headers: { authorization: 'Bearer ' + await tokenFcm(c), 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token: d.destino, notification: { title: msg.titulo, body: msg.texto }, data: { ir: msg.ir || '' }, android: { priority: 'HIGH', ttl: '86400s', notification: { channel_id: 'avisos', tag: msg.tag || 'geral' } } } }) });
  if (r.ok) return 'ok';
  const t = await r.text().catch(() => '');
  return r.status === 404 || /UNREGISTERED/.test(t) ? 'morto' : 'falha';
}

// ids: usuários que recebem (só os ativos). msg: { titulo, texto, ir: 'inicio'|'pendencias'|'dias', tag }. Sem valores em dinheiro: aparece na tela bloqueada
// equipe grande: vai em grupos, porque cada envio tem limite de aparelhos
export async function avisar(env, ids, msg) {
  const T = { ok: 0, falha: 0 }, L = [...new Set(ids)];
  for (let i = 0; i < L.length; i += 20) { const r = await avisarGrupo(env, L.slice(i, i + 20), msg); T.ok += r.ok; T.falha += r.falha; }
  return T;
}
async function avisarGrupo(env, ids, msg) {
  const R = { ok: 0, falha: 0 };
  try {
    const L = (await env.DB.prepare(`SELECT a.* FROM aparelhos a JOIN usuarios u ON u.id=a.usuario_id AND u.ativo=1 WHERE a.usuario_id IN (${ids.map(() => '?').join(',')}) ORDER BY a.visto DESC LIMIT ${MAX_ENVIOS}`).bind(...ids).all()).results;
    const mortos = [];
    await Promise.all(L.map(async (d) => {
      let s = 'falha'; try { s = await (d.tipo === 'fcm' ? enviarFcm : enviarWeb)(env, d, msg); } catch (e) { console.error('aviso', d.tipo, e && e.message); }
      if (s === 'ok') R.ok++; else R.falha++; if (s === 'morto') mortos.push(d.id);
    }));
    if (mortos.length) await env.DB.batch(mortos.map((id) => env.DB.prepare('DELETE FROM aparelhos WHERE id=?').bind(id)));
  } catch (e) { console.error('avisos', e && e.message); }
  return R;
}
export const idsGestores = async (env) => (await env.DB.prepare('SELECT id FROM usuarios WHERE gestor=1 AND ativo=1').all()).results.map((x) => x.id);
