// API do Space Logistics (Cloudflare Pages Functions + D1).
// Autenticação: Cloudflare Access (JWT). Autorização: tabela `usuarios`, gerida pelo gestor no app.
import CALC from '../public/lib/calc.js'; // o mesmo cálculo do app: o servidor refaz a conta ao salvar
import { TABELAS, MIGRAR, COLUNAS, VERSAO_ESQUEMA } from './esquema.js';
import { avisar, chavePublica, chaveOk, contaFcm, destinoWebOk, idAparelho, idsGestores, MAX_APARELHOS } from './avisos.js';
import ALERTAS from '../public/lib/alertas.js';
import { escrever, lerTextos, itensGestor } from './ia.js';
import { lerRespostas } from './agenda.js';
import { lerConfig, cmdsConfig, empsDe, mapaEmps, cmdsEmps, cmdsDias, cmdApagarDia, lerDias, lerDiaV, estavel, novaVersao, lerMetaPessoal, cmdMetaPessoal, lerPagamentos, cmdsPagamentos, lerPagEmp, cmdsPagEmp } from './repo.js';

// Configuração do Access: aceita os nomes TEAM_DOMAIN/POLICY_AUD ou os equivalentes em português (DOMINIO_EQUIPE/POLITICA_AUD,
// como o painel do Cloudflare traduzido pode ter sido preenchido); espaços sobrando no valor colado são ignorados.
// TEAM_DOMAIN aceita o valor colado com "https://" e/ou "/" no fim (o painel mostra a URL inteira): fica só o host.
const teamDe = (env) => String(env.TEAM_DOMAIN || env.DOMINIO_EQUIPE || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').trim();
const audDe = (env) => String(env.POLICY_AUD || env.POLITICA_AUD || '').trim();
const nomeLetra = (i) => { let n = i, t = ''; do { t = String.fromCharCode(65 + (n % 26)) + t; n = Math.floor(n / 26) - 1; } while (n >= 0); return t; };
const J = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' },
  });
const erro = (status, codigo, extra = {}) => J({ erro: codigo, ...extra }, status);

/* ---------------- JWT do Cloudflare Access ---------------- */
const b64u = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const dec = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));
const jwksCache = {}; // por team domain: { at, keys, forcadoEm }
const jwksNeg = new Map(); // team|kid -> até quando o kid desconhecido é recusado sem nova busca
const JWKS_TIMEOUT = 3000, JWKS_TTL = 10 * 60e3, KID_NEG_TTL = 60e3, JWKS_FORCA_MIN = 10e3;
const KID_OK = /^[A-Za-z0-9._-]{1,128}$/;

async function chaves(team, forcar) {
  const c = jwksCache[team], agora = Date.now();
  if (c && !forcar && agora - c.at < JWKS_TTL) return c.keys;
  // atualização forçada (kid novo) no máximo 1 vez a cada 10 s por team: kid inventado não vira fila de buscas
  if (c && forcar && c.forcadoEm && agora - c.forcadoEm < JWKS_FORCA_MIN) return c.keys;
  if (c && forcar) c.forcadoEm = agora;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), JWKS_TIMEOUT);
  try {
    const r = await fetch(`https://${team}/cdn-cgi/access/certs`, { signal: ctl.signal });
    if (!r.ok) throw new Error('jwks');
    const j = await r.json();
    jwksCache[team] = { at: Date.now(), keys: Array.isArray(j.keys) ? j.keys : [], forcadoEm: c && c.forcadoEm };
    return jwksCache[team].keys;
  } catch (e) {
    // falha ou lentidão da Cloudflare: não é culpa do token. Com chaves em cache segue com elas e tenta de novo em ~30 s;
    // se a busca era para um kid desconhecido (ou não há cache), o resultado é "indisponível" (503), nunca "token inválido" (401)
    if (c) c.at = Date.now() - JWKS_TTL + 30e3;
    if (c && !forcar) return c.keys;
    const x = new Error('jwks_indisponivel'); x.indisponivel = true; throw x;
  } finally { clearTimeout(t); }
}

export async function verificarJwt(token, env) {
  if (typeof token !== 'string' || token.length > 4096) throw new Error('formato');
  const p = token.split('.');
  if (p.length !== 3 || !p[0] || !p[1] || !p[2]) throw new Error('formato');
  let head, pay;
  try { head = dec(p[0]); pay = dec(p[1]); } catch { throw new Error('formato'); }
  // cabeçalho malformado é recusado antes de qualquer busca de chaves
  if (!head || typeof head !== 'object' || !pay || typeof pay !== 'object') throw new Error('formato');
  if (head.alg !== 'RS256') throw new Error('alg');
  if (typeof head.kid !== 'string' || !KID_OK.test(head.kid)) throw new Error('kid');
  const team = teamDe(env), nk = team + '|' + head.kid;
  let jwk = (await chaves(team, false)).find((k) => k.kid === head.kid);
  if (!jwk) {
    if ((jwksNeg.get(nk) || 0) > Date.now()) throw new Error('kid'); // kid desconhecido visto há pouco: sem nova busca
    jwk = (await chaves(team, true)).find((k) => k.kid === head.kid);
    if (!jwk) {
      if (jwksNeg.size > 200) for (const [k, ate] of jwksNeg) if (ate <= Date.now()) jwksNeg.delete(k);
      if (jwksNeg.size <= 400) jwksNeg.set(nk, Date.now() + KID_NEG_TTL);
      throw new Error('kid');
    }
  }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(p[2]), new TextEncoder().encode(p[0] + '.' + p[1]));
  if (!ok) throw new Error('assinatura');
  const agora = Math.floor(Date.now() / 1000);
  if (!pay.exp || pay.exp < agora) throw new Error('expirado');
  if (pay.nbf && pay.nbf > agora + 60) throw new Error('nbf');
  if (pay.iss !== `https://${team}`) throw new Error('iss');
  const aud = Array.isArray(pay.aud) ? pay.aud : [pay.aud];
  if (!aud.includes(audDe(env))) throw new Error('aud');
  const email = String(pay.email || '').trim().toLowerCase();
  if (!email) throw new Error('sem email');
  return email;
}

async function emailDaRequisicao(request, env) {
  // atalho de desenvolvimento: só com DEV_EMAIL definido (.dev.vars) E host local
  const host = new URL(request.url).hostname;
  if (env.DEV_EMAIL && (host === 'localhost' || host === '127.0.0.1')) return String(env.DEV_EMAIL).trim().toLowerCase();
  if (!teamDe(env) || !audDe(env) || /^(SUA-|COLE-)/.test(teamDe(env) + audDe(env))) {
    const e = new Error('config'); e.config = true; throw e;
  }
  const t = request.headers.get('cf-access-jwt-assertion');
  if (!t) throw new Error('sem token');
  return verificarJwt(t, env);
}

/* ---------------- esquema do banco ---------------- */
const prontos = new WeakSet();
const legado_ = async (env) => (await env.DB.prepare('PRAGMA table_info(dias)').all()).results.some((c) => c.name === 'json');
const UPSERT_META = "INSERT INTO meta (chave,valor) VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor";
async function versaoEsquema(env) {
  try { const r = await env.DB.prepare("SELECT valor FROM meta WHERE chave='esquema'").first(); return r ? +r.valor || 0 : 0; }
  catch { return 0; } // sem a tabela `meta`: banco anterior a esta versão
}
export async function garantirEsquema(env) {
  if (prontos.has(env.DB)) return;
  // versão já aplicada: nenhuma instrução de DDL (nem PRAGMA) por requisição
  if ((await versaoEsquema(env)) >= VERSAO_ESQUEMA) { prontos.add(env.DB); return; }
  // banco antigo (dias em JSON, empresas em `config`): migra uma vez, numa transação
  if (await legado_(env)) {
    try { await env.DB.batch(MIGRAR.map((q) => env.DB.prepare(q))); }
    catch (e) { if (await legado_(env)) throw e; } // outra requisição migrou primeiro
  }
  await env.DB.batch(TABELAS.map((q) => env.DB.prepare(q)));
  for (const [t, c, tipo] of COLUNAS) {
    if ((await env.DB.prepare(`PRAGMA table_info(${t})`).all()).results.some((x) => x.name === c)) continue;
    try { await env.DB.prepare(`ALTER TABLE ${t} ADD COLUMN ${c} ${tipo}`).run(); }
    catch (e) { if (!/duplicate column/i.test(String(e && e.message))) throw e; } // outra requisição acrescentou primeiro
  }
  // banco já migrado que ainda tem a coluna `km` em `dias` (o km vive só nas rotas)
  if ((await env.DB.prepare('PRAGMA table_info(dias)').all()).results.some((c) => c.name === 'km')) {
    try { await env.DB.prepare('ALTER TABLE dias DROP COLUMN km').run(); } catch (e) { /* outra requisição removeu primeiro */ }
  }
  await env.DB.prepare(UPSERT_META).bind('esquema', String(VERSAO_ESQUEMA)).run();
  prontos.add(env.DB);
}

/* ---------------- datas e textos ---------------- */
const pad2 = (x) => String(x).padStart(2, '0');
const isoD = (d) => d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
const dUTC = (s) => new Date(s + 'T00:00:00Z');
const dataReal = (s) => DATA.test(s || '') && isoD(dUTC(s)) === s;
const dbr = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
const brl = (x) => 'R$ ' + (+x || 0).toFixed(2).replace('.', ',');
const DIAS_CARGA = 90; // o app abre com os últimos 90 dias; o resto é buscado quando o gestor/motorista escolhe um mês antigo
const corte = () => isoD(new Date(Date.now() - DIAS_CARGA * 864e5));
// período liberado: dia; semana (domingo a sábado); mês inteiro
function faixa(escopo, data) {
  const d = dUTC(data);
  if (escopo === 'dia') return [data, data];
  if (escopo === 'mes') return [isoD(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))), isoD(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))];
  const a = new Date(d.getTime() - d.getUTCDay() * 864e5);
  return [isoD(a), isoD(new Date(a.getTime() + 6 * 864e5))];
}

/* ---------------- saneamento ---------------- */
const n = (x) => (isFinite(+x) ? +x : 0);
const n0 = (x) => Math.max(0, n(x));
const idc = (x) => String(x == null ? '' : x).replace(/[^\w-]/g, '').slice(0, 40);
const tm = (x) => (/^\d{1,2}:\d{2}$/.test(x || '') ? x : '');
// horário válido (ou vazio): 00:00 a 23:59. Usado ao gravar o dia e ao restaurar backup
const horaOk = (t) => !t || /^([01]?\d|2[0-3]):[0-5]\d$/.test(t);
const horarioRuim = (rotas, topo) => (Array.isArray(rotas) ? rotas : []).some((r) => r && !(horaOk(r.ini) && horaOk(r.fim))) || (topo && !(horaOk(topo.ini) && horaOk(topo.fim)));
const DATA = /^\d{4}-\d{2}-\d{2}$/;
// Despesas são do motorista: ficam só no aparelho dele e NUNCA são gravadas nem devolvidas pelo servidor.
// `semDesp` também limpa registros antigos que ainda tenham o campo.
const semDesp = (d) => (d && (d.desp || d.dep) ? { ...d, desp: [], dep: 0 } : d);

// Valor fora do que é plausível: 400 valor_implausivel com { campo, msg } para o app mostrar ao gestor/motorista
export class ValorInvalido extends Error {
  constructor(campo, msg) { super('valor_implausivel'); this.http = 400; this.extra = { campo, msg }; }
}
// tetos realistas (rota = uma linha do dia; config = por empresa)
export const TETOS = { ent: 5000, fal: 5000, par: 5000, km: 2000, hr: 24, un: 1000, fx: 1000, bex: 50000, metaGanho: 1e6, regraMin: 100000, regraVal: 100000, regraValPacote: 1000 };
// número do pedido dentro de [min, max]; vazio/ausente = 0; texto que não é número também (como antes)
// `zera`: abaixo do mínimo vira 0 em silêncio (comportamento antigo dos campos do dia); sem ele, é recusado
function lim(v, max, rotulo, campo, min = 0, zera = false) {
  if (v == null || v === '' || !isFinite(+v)) return 0;
  const x = +v;
  if (zera && x < min) return 0;
  if (x < min || x > max) throw new ValorInvalido(campo, `${rotulo}: ${x} fora do permitido (${min} a ${max})`);
  return x;
}

export function cleanRegra(r, rotulo = 'Regra') {
  r = r || {};
  const tipo = ['fixo', 'todos', 'pkg'].includes(r.tipo) ? r.tipo : 'fixo';
  return {
    nome: String(r.nome || '').trim().slice(0, 40),
    dia: isFinite(+r.dia) ? +r.dia : -1, min: lim(r.min, TETOS.regraMin, rotulo + ' (mínimo)', 'regras.min'),
    tipo,
    val: lim(r.val, tipo === 'fixo' ? TETOS.regraVal : TETOS.regraValPacote, rotulo + ' (valor)', 'regras.val'), modo: r.modo === 'cond' ? 'cond' : 'acum',
    ...(DATA.test(r.ini || '') && DATA.test(r.fim || '') && r.fim >= r.ini ? { ini: r.ini, fim: r.fim } : {}),
  };
}
// dia do mês em que a empresa paga a quinzena: 1 a 31, ou 0 = não informado
const diaPg = (v, rotulo, campo) => { const x = lim(v, 31, rotulo, campo); if (x !== Math.floor(x)) throw new ValorInvalido(campo, `${rotulo}: ${x} não é um dia do mês`); return x; };
// regra de pagamento da empresa (formato em lib/calc.js). null = quinzenal, com pg1 e pg2
const regraPag = (g, R) => {
  if (!g || g.t === 'qui') return null;
  const num = (v, min, max, nome) => { const x = +v; if (v == null || v === '' || !Number.isInteger(x) || x < min || x > max) throw new ValorInvalido('pag', `${R}${nome} deve ser um número de ${min} a ${max}`); return x; };
  if (g.t === 'sem') return { t: 'sem', fecha: num(g.fecha, 0, 6, 'dia em que a semana fecha'), dia: num(g.dia, 0, 6, 'dia da semana do pagamento'), mais: num(g.mais || 0, 0, 3, 'semanas depois') };
  if (g.t === 'mes') return { t: 'mes', fecha: num(g.fecha, 1, 31, 'dia em que o mês fecha'), dia: num(g.dia, 1, 31, 'dia do pagamento') };
  if (g.t === 'dias') { if (!dataReal(g.ini)) throw new ValorInvalido('pag', R + 'informe a data em que um período começa'); return { t: 'dias', cada: num(g.cada, 1, 31, 'intervalo em dias'), ini: g.ini, apos: num(g.apos || 0, 0, 45, 'dias depois do fim') }; }
  throw new ValorInvalido('pag', R + 'regra de pagamento desconhecida');
};
// empresa que saiu do cadastro do motorista mas ainda tem dias dele: só nome e datas de pagamento, para a previsão. Não entra na escolha da rota
const pgForaDoCadastro = (todas, dele, dias) => {
  const usadas = new Set(dias.flatMap((d) => [...(d.dia.rotas || []).map((r) => r.emp), ...(d.dia.bonL || []).map((b) => b.e)]));
  return todas.filter((e) => usadas.has(e.id) && !dele.some((x) => x.id === e.id)).map((e) => ({ id: e.id, nome: e.nome, pg1: e.pg1 || 0, pg2: e.pg2 || 0, pag: e.pag || null }));
};
// `antes`: config gravada. App antigo não envia a regra nem os dias de pagamento: ausente mantém o que está no banco; 0 (ou null na regra) apaga
export function cleanConfig(c, antes) {
  c = c || {};
  const era = Object.fromEntries(((antes && antes.empresas) || []).map((e) => [e.id, e]));
  const vistos = new Set();
  const emps = (Array.isArray(c.empresas) ? c.empresas : []).slice(0, 40).map((e, i) => {
    const nome = String((e && e.nome) || 'Empresa ' + (i + 1)).slice(0, 40), R = nome + ': ';
    const id = idc(e && e.id) || 'e' + i;
    // dois itens com o mesmo id violariam a chave única de empresa_regras (500): recusa com 400 em vez de escolher um deles em silêncio
    if (vistos.has(id)) throw Object.assign(new Error('empresa_repetida'), { http: 400, extra: { id } });
    vistos.add(id);
    return {
      id, nome,
      un: lim(e && e.un, TETOS.un, R + 'valor por pacote', 'un'), fx: lim(e && e.fx, TETOS.fx, R + 'valor fixo', 'fx'),
      metaGanho: lim(e && e.metaGanho, TETOS.metaGanho, R + 'meta de ganhos', 'metaGanho'), metaSuc: lim(e && e.metaSuc, 100, R + 'meta de sucesso (%)', 'metaSuc'),
      pg1: diaPg(e && e.pg1 != null ? e.pg1 : (era[id] || {}).pg1, R + 'dia de pagamento da 1ª quinzena', 'pg1'), pg2: diaPg(e && e.pg2 != null ? e.pg2 : (era[id] || {}).pg2, R + 'dia de pagamento da 2ª quinzena', 'pg2'),
      pag: regraPag(e && e.pag !== undefined ? e.pag : (era[id] || {}).pag, R),
      regras: (Array.isArray(e && e.regras) ? e.regras : []).slice(0, 40).map((r, j) => cleanRegra(r, R + 'regra ' + (j + 1))),
    };
  });
  return { empresas: emps };
}

// Restauração de backup / importação do gestor: os valores já foram calculados antes, então são mantidos.
// `u` = usuário dono do dia. mot/mn são sempre forçados para o dono.
export function cleanDiaBackup(v, u) {
  v = v || {};
  const mot = u.id, mn = String(u.nome || u.email || '').slice(0, 40);
  const rotas = (Array.isArray(v.rotas) ? v.rotas : []).slice(0, 30).map((r) => ({
    nome: String((r && r.nome) || '').slice(0, 40), emp: idc(r && r.emp), en: String((r && r.en) || '').slice(0, 40),
    mot, mn, un: n0(r && r.un), fx: n0(r && r.fx), ent: n0(r && r.ent), fal: n0(r && r.fal), par: n0(r && r.par),
    km: n0(r && r.km), bex: n(r && r.bex), ini: tm(r && r.ini), fim: tm(r && r.fim), hr: n0(r && r.hr),
  }));
  const o = {
    ent: n0(v.ent), fal: n0(v.fal), par: n0(v.par), km: n0(v.km), ini: tm(v.ini), fim: tm(v.fim), hr: n0(v.hr), bex: n(v.bex),
    bon: n(v.bon), gan: n(v.gan), obs: '',
    dep: 0, un: n0(v.un), rotas, desp: [],
    bonL: (Array.isArray(v.bonL) ? v.bonL : []).slice(0, 60).map((b) => ({ m: mot, e: idc(b && b.e), v: n(b && b.v) })),
  };
  o.bonE = {}; o.bonL.forEach((b) => { o.bonE[b.e] = (o.bonE[b.e] || 0) + b.v; });
  return o;
}

// Gravação ao vivo (PUT /api/dias): o servidor refaz TODAS as contas (horas, bônus, ganho).
// ctx = { data, E: empresas, antigo: registro salvo ou null, restringe: true para motorista }
// Motorista não altera preço por pacote, valor fixo nem bônus manual: vêm da empresa (ou do registro já salvo).
const nn = (x) => Math.min(1e6, Math.max(0, n(x)));
export function cleanDia(v, u, ctx) {
  v = v || {};
  const mot = u.id, mn = String(u.nome || u.email || '').slice(0, 40);
  const E = ctx.E && ctx.E.length ? ctx.E : [{ id: 'padrao', nome: 'Padrão', un: 0, fx: 0, regras: [] }];
  const ant = ctx.antigo && Array.isArray(ctx.antigo.rotas) ? ctx.antigo.rotas : [];
  // casa cada rota com a salva pela empresa e horários (não pela posição: remover uma não passa os valores à seguinte)
  const usadas = new Set(), lista = (Array.isArray(v.rotas) ? v.rotas : []).slice(0, 30);
  const igual = (a, r) => String(a.ini || '') === tm(r.ini) && String(a.fim || '') === tm(r.fim) && String(a.nome || '') === String(r.nome || '').slice(0, 40);
  // i0 = posição que a rota tinha no registro aberto: é a identidade dela, mesmo que mudem horários e nome
  const par_ = lista.map((r) => { const x = r && Number.isInteger(r.i0) ? ant[r.i0] : null; if (!x || usadas.has(x) || idc(x.emp) !== idc(r.emp)) return null; usadas.add(x); return x; });
  par_.forEach((p, i) => { if (p) return; const r = lista[i]; const x = ant.find((a) => !usadas.has(a) && idc(a.emp) === idc(r && r.emp) && igual(a, r || {})); if (x) { usadas.add(x); par_[i] = x; } });
  par_.forEach((x, i) => { if (x) return; const y = ant.find((a) => !usadas.has(a) && idc(a.emp) === idc(lista[i] && lista[i].emp)); if (y) { usadas.add(y); par_[i] = y; } });
  const rotas = lista.map((r, i) => {
    r = r || {};
    const emp = idc(r.emp), em = E.find((x) => x.id === emp), R = `Rota ${nomeLetra(i)}`;
    // o que vem do pedido é conferido contra tetos; o que o motorista não controla (preço, fixo, extra) vem da empresa/registro
    const ent = lim(r.ent, TETOS.ent, R + ': pacotes entregues', 'ent', 0, true), fal = lim(r.fal, TETOS.fal, R + ': insucessos', 'fal', 0, true), par = lim(r.par, TETOS.par, R + ': paradas', 'par', 0, true);
    const km = lim(r.km, TETOS.km, R + ': km', 'km', 0, true), hr = nn(r.hr); // horas: a soma do dia é limitada a 24 h (jornada_impossivel)
    if (par > 0 && par > ent + fal) throw new ValorInvalido('par', `${R}: ${par} paradas para ${ent + fal} pacotes (entregues + insucessos); paradas não podem superar os pacotes`);
    let un = 0, fx = 0, bex = 0;
    if (ctx.restringe) {
      const a = par_[i];
      un = a ? nn(a.un) : em ? nn(em.un) : 0;
      fx = a ? nn(a.fx) : em ? nn(em.fx) : 0;
      bex = a ? n(a.bex) : 0;
    } else {
      un = lim(r.un, TETOS.un, R + ': valor por pacote', 'un'); fx = lim(r.fx, TETOS.fx, R + ': valor fixo', 'fx');
      bex = lim(r.bex, TETOS.bex, R + ': bônus extra', 'bex', -TETOS.bex);
    }
    return { nome: String(r.nome || '').slice(0, 40), emp, en: String(r.en || '').slice(0, 40), mot, mn, un, fx, ent, fal, par,
      km, bex, ini: tm(r.ini), fim: tm(r.fim), hr };
  });
  const empNome = (id, r) => ((E.find((x) => x.id === id) || {}).nome) || (r && r.en) || 'Empresa';
  const dia = CALC.montarDia(ctx.data, rotas, [], '', ctx.antigo || null, { E, mdef: mot, empNome, motNome: () => mn });
  // centavos: bônus por empresa e ganho do dia gravados com 2 casas (calc.js, igual no app e na web, não muda)
  const c2 = (x) => Math.round((+x || 0) * 100 + 1e-9) / 100;
  dia.bonL.forEach((b) => { b.v = c2(b.v); });
  dia.bonE = {}; dia.bonL.forEach((b) => { dia.bonE[b.e] = c2((dia.bonE[b.e] || 0) + b.v); });
  dia.bon = c2(dia.bonL.reduce((a, b) => a + b.v, 0));
  dia.gan = c2(dia.base + dia.bon + dia.bex);
  delete dia.base;
  return dia;
}

/* ---------------- histórico de edições ---------------- */
function resumoDia(a, b) {
  if (!a && b) return `Criou o dia: ${b.ent} pacotes, ganho ${brl(b.gan)}`;
  if (a && !b) return `Excluiu o dia: ${a.ent} pacotes, ganho ${brl(a.gan)}`;
  const m = [];
  if (a.ent !== b.ent) m.push(`pacotes de ${a.ent} para ${b.ent}`);
  if (a.fal !== b.fal) m.push(`insucessos de ${a.fal} para ${b.fal}`);
  if (Math.abs((a.gan || 0) - b.gan) > 0.004) m.push(`ganho de ${brl(a.gan)} para ${brl(b.gan)}`);
  if (a.hr !== b.hr) m.push(`horas de ${CALC.fmtH(a.hr)} para ${CALC.fmtH(b.hr)}`);
  return 'Editou o dia: ' + (m.length ? m.join('; ') : 'ajustes nas rotas');
}
// comando de auditoria (vai junto com a alteração, na mesma transação)
const audCmd = (env, eu, o) => env.DB.prepare('INSERT INTO auditoria (por_id,por_nome,alvo_id,data,acao,resumo,antes,depois) VALUES (?,?,?,?,?,?,?,?)')
  .bind(eu.id, String(eu.nome || eu.email || '').slice(0, 60), o.alvo || null, o.data || null, o.acao, String(o.resumo || '').slice(0, 400),
    o.antes ? JSON.stringify(o.antes) : null, o.depois ? JSON.stringify(o.depois) : null);
const ROTULO = { un: 'valor por pacote', fx: 'valor fixo', metaGanho: 'meta de ganhos', metaSuc: 'meta de sucesso', nome: 'nome' };
function resumoConfig(a, b) {
  const out = [], am = Object.fromEntries(a.empresas.map((e) => [e.id, e]));
  b.empresas.forEach((e) => {
    const o = am[e.id];
    if (!o) { out.push('nova empresa ' + e.nome); return; }
    const ch = ['nome', 'un', 'fx', 'metaGanho', 'metaSuc'].filter((f) => o[f] !== e[f]).map((f) => `${ROTULO[f]} de ${o[f]} para ${e[f]}`);
    const pa = CALC.descrevePagamento(o) || 'sem data', pb = CALC.descrevePagamento(e) || 'sem data'; if (pa !== pb) ch.push(`pagamento de ${pa} para ${pb}`);
    if (JSON.stringify(o.regras) !== JSON.stringify(e.regras)) ch.push('regras de bônus');
    if (ch.length) out.push(e.nome + ': ' + ch.join(', '));
  });
  a.empresas.forEach((o) => { if (!b.empresas.some((e) => e.id === o.id)) out.push('removeu a empresa ' + o.nome); });
  return out.join(' | ');
}

// hoje no horário de Brasília (UTC-3)
const hojeBR = () => isoD(new Date(Date.now() - 3 * 3600 * 1000));
// motorista só lança/edita dias anteriores a hoje (retroativos) ou de mês fechado se o gestor liberou aquele dia (dia, semana ou mês)
async function bloqueado(env, eu, motId, data) {
  if (eu.gestor) return null;
  const fechado = !!(await env.DB.prepare('SELECT 1 x FROM fechamentos WHERE mes=?').bind(data.slice(0, 7)).first());
  const motivo = fechado ? 'mes_fechado' : data < hojeBR() ? 'retroativo' : null;
  if (!motivo) return null;
  const l = await env.DB.prepare("SELECT 1 x FROM liberacoes WHERE (mot_id=? OR mot_id='*') AND ini<=? AND fim>=? AND expira>datetime('now')").bind(motId, data, data).first();
  return l ? null : motivo;
}

// meses de pagamentos que o gestor recebe no boot (o atual e os 6 anteriores)
const MESES_PAG = 7;
const mesAtras = (mes, k) => { const t = +mes.slice(0, 4) * 12 + (+mes.slice(5, 7) - 1) - k; return Math.floor(t / 12) + '-' + pad2((t % 12) + 1); };
const MES_OK = /^\d{4}-(0[1-9]|1[0-2])$/;
// valor pago (opcional): ausente/vazio = sem valor; texto que não é número = recusado; fora de 0..1e6 = valor_implausivel
function valorPago(v) {
  if (v == null || v === '') return { v: null };
  if (typeof v === 'boolean' || !isFinite(+v)) return { e: erro(400, 'valor_invalido') };
  const x = +v;
  if (x < 0 || x > 1e6) throw new ValorInvalido('valor', `Valor pago: ${x} fora do permitido (0 a 1000000)`);
  return { v: Math.round(x * 100) / 100 };
}
// ganho dos dias na hora da baixa: pode ser negativo (desconto lançado num dia)
function brutoPago(v) {
  if (v == null || v === '') return { v: null };
  return typeof v === 'boolean' || !isFinite(+v) || Math.abs(+v) > 1e6 ? { e: erro(400, 'valor_invalido') } : { v: Math.round(+v * 100) / 100 };
}
const msgPedido = (acao, D) => ({ titulo: acao === 'liberar' ? 'Edição liberada' : 'Pedido recusado', texto: acao === 'liberar' ? `Você já pode editar ${D.length > 1 ? 'os dias ' : 'o dia '}${D.map(dbr).join(', ')}. Vale por 7 dias.` : `O gestor recusou o pedido ${D.length > 1 ? 'dos dias ' : 'do dia '}${D.map(dbr).join(', ')}.`, ir: 'dias', tag: 'pedido-' + D[0] });
const msgPago = (mes, q) => ({ titulo: 'Quinzena paga', texto: `A ${q}ª quinzena de ${mes.slice(5)}/${mes.slice(0, 4)} foi marcada como paga.`, ir: 'inicio', tag: 'pago-' + mes + '-' + q });
// a baixa da quinzena inteira (apps antigos) cobre todas as empresas: não serve se alguma tem outra regra ou se parte dos dias já foi paga por empresa. Aceitar pagaria duas vezes
const MSG_POR_EMPRESA = 'Agora o pagamento é marcado por empresa. Atualize o app e use a tela Pagamentos.';
async function soPorEmpresa(env, mots, mes, q) {
  if ((await cfgGeral(env)).empresas.some((e) => e.pag)) return true;
  const ini = mes + (q === 1 ? '-01' : '-16'), fim = mes + (q === 1 ? '-15' : '-31');
  return (await lerPagEmp(env, { desde: ini })).some((p) => p.ini <= fim && mots.includes(p.mot));
}
const msgPagoEmp = (L, E) => ({ titulo: L.length === 1 ? 'Pagamento marcado como feito' : 'Pagamentos marcados como feitos', texto: L.slice(0, 3).map((x) => `${E.get(x.emp)}: ${CALC.nomePeriodo(x.ini, x.fim)}`).join('. ') + (L.length > 3 ? `. E mais ${L.length - 3}.` : '.'), ir: 'inicio', tag: 'pago-' + L[0].emp + '-' + L[0].ini });
const resumoPag = (nome, mes, q, a, b) => {
  const per = `${q}ª quinzena de ${mes.slice(5)}/${mes.slice(0, 4)}`;
  if (!b) return `Desfez o pagamento da ${per} de ${nome}`;
  return `${a ? 'Alterou' : 'Marcou como pago'} o pagamento da ${per} de ${nome}${b.valor != null ? ' (' + brl(b.valor) + ')' : ''}`;
};

// limpeza leve (no máximo 1x por hora por instância): liberações vencidas há 30 dias, pedidos resolvidos há 90 e auditoria com mais de 730 dias (única regra de retenção)
let ultimaManutencao = 0;
// mensagens dos últimos 30 dias. Motorista: as que recebeu; gestor: as enviadas (por qualquer gestor), com quem já leu
const lerRecados = async (env, uid) => (await env.DB.prepare("SELECT lote id,texto,de_nome de,em,lido FROM recados WHERE para_id=? AND em>=datetime('now','-30 day') ORDER BY em DESC, lote LIMIT 20").bind(uid).all()).results;
async function lerEnviados(env) {
  const r = (await env.DB.prepare("SELECT lote,para_id,de_nome,texto,em,lido FROM recados WHERE lote IN (SELECT lote FROM recados WHERE em>=datetime('now','-30 day') GROUP BY lote ORDER BY MAX(em) DESC, lote LIMIT 20) ORDER BY em DESC, lote, para_id").all()).results, m = new Map();
  r.forEach((x) => { if (!m.has(x.lote)) m.set(x.lote, { id: x.lote, texto: x.texto, de: x.de_nome, em: x.em, para: [] }); m.get(x.lote).para.push({ mot: x.para_id, lido: x.lido || '' }); });
  return [...m.values()];
}
async function manutencao(env) {
  if (Date.now() - ultimaManutencao < 3600e3) return;
  ultimaManutencao = Date.now();
  try {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM liberacoes WHERE expira < datetime('now','-30 day')"),
      env.DB.prepare("DELETE FROM pedidos_liberacao WHERE status<>'aberto' AND criado < datetime('now','-90 day')"),
      env.DB.prepare("DELETE FROM auditoria WHERE em < datetime('now','-730 day')"),
      env.DB.prepare("DELETE FROM aparelhos WHERE visto < datetime('now','-180 day')"),
      env.DB.prepare("DELETE FROM recados WHERE em < datetime('now','-90 day')"),
      env.DB.prepare('DELETE FROM conferencias WHERE NOT EXISTS (SELECT 1 FROM dias d WHERE d.usuario_id=conferencias.usuario_id AND d.data=conferencias.data AND d.atualizado=conferencias.versao)'),
    ]);
  } catch (e) { console.error('manutencao', e && e.message); }
}
export const _manutencao = (env) => { ultimaManutencao = 0; return manutencao(env); }; // gancho para os testes
// libera um dia para um motorista (usado pela tela de liberações e pela resposta a um pedido)
// idempotente: a mesma liberação (motorista, escopo e período) ainda vigente é reaproveitada, não duplicada
async function cmdsLiberar(env, eu, mot, nome, escopo, data) {
  const [ini, fim] = faixa(escopo, data);
  const ja = await env.DB.prepare("SELECT id FROM liberacoes WHERE mot_id=? AND escopo=? AND ini=? AND fim=? AND expira>datetime('now') ORDER BY criada DESC LIMIT 1").bind(mot, escopo, ini, fim).first();
  const id = ja ? ja.id : novoId();
  const resolve = mot === '*' ? env.DB.prepare("UPDATE pedidos_liberacao SET status='liberado',resolvido=datetime('now') WHERE status='aberto' AND data>=? AND data<=?").bind(ini, fim)
    : env.DB.prepare("UPDATE pedidos_liberacao SET status='liberado',resolvido=datetime('now') WHERE status='aberto' AND mot_id=? AND data>=? AND data<=?").bind(mot, ini, fim);
  if (ja) return { ini, fim, id, repetido: true, cmds: [resolve] };
  return { ini, fim, id, cmds: [
    // o NOT EXISTS fecha a janela entre a leitura acima e a gravação (dois envios ao mesmo tempo)
    env.DB.prepare("INSERT INTO liberacoes (id,mot_id,escopo,ini,fim,por_id,expira) SELECT ?,?,?,?,?,?,datetime('now','+7 day') WHERE NOT EXISTS (SELECT 1 FROM liberacoes WHERE mot_id=? AND escopo=? AND ini=? AND fim=? AND expira>datetime('now'))")
      .bind(id, mot, escopo, ini, fim, eu.id, mot, escopo, ini, fim),
    resolve,
    audCmd(env, eu, { acao: 'liberar', alvo: mot === '*' ? null : mot, data: ini, resumo: `Liberou a edição ${ini === fim ? 'do dia ' + dbr(ini) : 'de ' + dbr(ini) + ' a ' + dbr(fim)} para ${nome} (vale por 7 dias)` }),
  ] };
}

// guarda de versão: derruba o lote inteiro (json inválido de propósito) se o dia mudou desde a leitura
const guardaDia = (env, mot, data, v) => env.DB.prepare("SELECT CASE WHEN COALESCE((SELECT atualizado FROM dias WHERE usuario_id=? AND data=?),'0') <> ? THEN json('versao_mudou') END").bind(mot, data, v);
const ehGuarda = (e) => /malformed JSON/i.test(String(e && e.message));
const ehUnico = (e) => /UNIQUE constraint failed/i.test(String(e && e.message));
// versão da config (If-Match no PUT /config)
const cfgVersao = async (env) => { const r = await env.DB.prepare("SELECT valor FROM meta WHERE chave='config_v'").first(); return r ? r.valor : '0'; };
const cmdCfgVersao = (env, v) => env.DB.prepare(UPSERT_META).bind('config_v', v);
const guardaCfg = (env, v) => env.DB.prepare("SELECT CASE WHEN COALESCE((SELECT valor FROM meta WHERE chave='config_v'),'0') <> ? THEN json('versao_mudou') END").bind(v);

// Grava dias reprocessados em lotes, cada dia com a guarda da versão lida (v). Lote que perde a corrida volta
// para dia a dia; o que mudou no meio do caminho vira `conflitos` e NÃO é sobrescrito.
// itens: [{ id, data, dia, v, aud? }]
async function gravarGuardado(env, itens, tam = 25) {
  const gravados = [], conflitos = [];
  for (let i = 0; i < itens.length; i += tam) {
    const parte = itens.slice(i, i + tam);
    try {
      await env.DB.batch([...parte.map((x) => guardaDia(env, x.id, x.data, x.v)), ...cmdsDias(env, parte, novaVersao()), ...parte.map((x) => x.aud).filter(Boolean)]);
      gravados.push(...parte);
    } catch (e) {
      if (!ehGuarda(e)) throw e;
      for (const x of parte) {
        try { await env.DB.batch([guardaDia(env, x.id, x.data, x.v), ...cmdsDias(env, [x], novaVersao()), ...(x.aud ? [x.aud] : [])]); gravados.push(x); }
        catch (e2) { if (!ehGuarda(e2)) throw e2; conflitos.push({ mot: x.id, data: x.data }); }
      }
    }
  }
  return { gravados, conflitos };
}

const MAX_PEDIDOS_ABERTOS = 20; // pedidos de liberação abertos por motorista
const MAXBODY = 2 * 1024 * 1024;
const MAXBACKUP = 40 * 1024 * 1024; // o backup exporta tudo e volta inteiro: precisa caber anos de dias
async function corpo(request, max = MAXBODY) {
  // tamanho declarado: recusa antes de ler o corpo (o texto lido continua conferido, pois o cabeçalho pode faltar ou mentir)
  const cl = +request.headers.get('content-length');
  if (isFinite(cl) && cl > max) { const e = new Error('grande'); e.http = 413; throw e; }
  const t = await request.text();
  if (t.length > max) { const e = new Error('grande'); e.http = 413; throw e; }
  try { return JSON.parse(t || '{}'); } catch { const e = new Error('json'); e.http = 400; throw e; }
}

// lote único: o D1 grava tudo ou nada, e o lote inteiro conta como uma consulta no limite do plano
const lote = async (env, cmds) => { if (cmds.length) await env.DB.batch(cmds); };
// registro antigo (sem rotas) vira uma rota única
function legado(v, emp, en) {
  if (Array.isArray(v.rotas) && v.rotas.length) return v;
  const ent = n(v.ent);
  const un = v.un != null ? n(v.un) : ent ? Math.round(((n(v.gan) - n(v.bon) - n(v.bex)) / ent) * 100) / 100 : 0;
  return { ...v, rotas: [{ emp, en, un, ent: v.ent, fal: v.fal, par: v.par, km: v.km, ini: v.ini, fim: v.fim, hr: v.hr, bex: v.bex }],
    bonL: Array.isArray(v.bonL) ? v.bonL : n(v.bon) ? [{ e: emp, v: n(v.bon) }] : [] };
}

/* ---------------- usuários ---------------- */
const uOut = (r, emps) => ({
  id: r.id, email: r.email, nome: r.nome, gestor: !!r.gestor, motorista: !!r.motorista,
  veic: r.veic, placa: r.placa, emps: emps || [], ativo: !!r.ativo,
});
const usuariosOut = async (env, mapa) => {
  const [m, rows] = await Promise.all([mapa || mapaEmps(env), env.DB.prepare('SELECT * FROM usuarios ORDER BY nome COLLATE NOCASE').all()]);
  return rows.results.map((r) => uOut(r, m[r.id]));
};
const perfis = (o) => [o.gestor ? 'gestor' : '', o.motorista ? 'motorista' : ''].filter(Boolean).join(' e ');
const novoId = () => 'u' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120;

async function achar(env, email) {
  let u = await env.DB.prepare('SELECT * FROM usuarios WHERE email=?').bind(email).first();
  if (!u) {
    const ini = String(env.GESTOR_INICIAL || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (ini.includes(email)) {
      const id = novoId();
      await env.DB.prepare('INSERT INTO usuarios (id,email,nome,gestor,motorista,ativo) VALUES (?,?,?,?,?,1)')
        .bind(id, email, email.split('@')[0], 1, 0).run();
      u = await env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(id).first();
    }
  }
  return u;
}

const cfgGeral = (env) => lerConfig(env);
const gestoresAtivos = async (env) =>
  (await env.DB.prepare('SELECT COUNT(*) c FROM usuarios WHERE gestor=1 AND ativo=1').first()).c;

/* ---------------- limite de escritas (por usuário, por instância; freia laço de reenvio ou script, não é cota de negócio) ---------------- */
const LIM_ESCRITAS = 120, LIM_JANELA = 60e3, janelas = new Map();
function estourou(chave) {
  const agora = Date.now(), j = janelas.get(chave) || [];
  const rec = j.filter((t) => agora - t < LIM_JANELA);
  rec.push(agora); janelas.set(chave, rec);
  if (janelas.size > 500) for (const [k, v] of janelas) if (!v.length || agora - v[v.length - 1] > LIM_JANELA) janelas.delete(k);
  return rec.length > LIM_ESCRITAS;
}
export const _limpaLimite = () => janelas.clear(); // gancho para os testes

/* ---------------- restauração de backup ---------------- */
// lista: [{ id, data, dia }] já saneados. Ignora meses fechados (e os lista), audita o 'antes' de cada dia, não regrava o que já é igual
// e usa guarda de versão: dia alterado por outra pessoa durante a restauração não é sobrescrito (vai em `conflitos`).
async function restaurarDias(env, eu, lista) {
  const fechados = new Set((await env.DB.prepare('SELECT mes FROM fechamentos').all()).results.map((x) => x.mes));
  const mesesFechados = new Set();
  let diasFechados = 0;
  const validos = lista.filter((x) => { const mes = x.data.slice(0, 7); if (!fechados.has(mes)) return true; mesesFechados.add(mes); diasFechados++; return false; });
  const atuais = new Map();
  await Promise.all([...new Set(validos.map((x) => x.data.slice(0, 7)))].map(async (mes) => {
    (await lerDias(env, { de: mes + '-01', ate: mes + '-31' })).forEach((d) => atuais.set(d.mot + '|' + d.data, d));
  }));
  const itens = []; let iguais = 0;
  for (const x of validos) {
    const a = atuais.get(x.id + '|' + x.data), antes = a ? semDesp(a.dia) : null;
    if (antes && estavel(antes) === estavel(semDesp(x.dia))) { iguais++; continue; }
    itens.push({ ...x, v: a ? a.atualizado : '0',
      aud: audCmd(env, eu, { acao: 'backup', alvo: x.id, data: x.data, resumo: 'Restaurou do backup. ' + resumoDia(antes, x.dia), antes, depois: x.dia }) });
  }
  const { gravados, conflitos } = await gravarGuardado(env, itens);
  return { dias: gravados.length + iguais, gravados: gravados.length, inalterados: iguais, dias_fechados: diasFechados,
    meses_fechados: [...mesesFechados].sort(), conflitos: conflitos.slice(0, 50) };
}

/* ---------------- roteador ---------------- */
export async function handle(request, env, ctx) {
  // o aviso sai depois da resposta (ctx.waitUntil); sem ctx, como nos testes, espera
  const avisa = async (ids, msg) => { const p = (async () => avisar(env, typeof ids === 'function' ? await ids() : ids, msg))().catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p; };
  try {
    const url = new URL(request.url);
    // %zz e afins: caminho malformado é 400, antes de qualquer outra coisa (banco, esquema, autenticação)
    let seg;
    try { seg = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent); }
    catch { return erro(400, 'caminho_invalido'); }
    if (!env.DB) return erro(500, 'sem_banco');
    await garantirEsquema(env);
    const m = request.method;

    // proteção contra CSRF: escrita exige cabeçalho próprio (navegador não o envia entre sites sem CORS)
    if (m !== 'GET' && request.headers.get('x-app') !== '1') return erro(403, 'csrf');

    let email;
    try { email = await emailDaRequisicao(request, env); }
    catch (e) {
      if (e.config) return erro(500, 'access_nao_configurado');
      if (e.indisponivel) { const r = erro(503, 'acesso_indisponivel'); r.headers.set('retry-after', '5'); return r; } // chaves do Access fora do ar: o app tenta de novo, sem derrubar a sessão
      return erro(401, 'nao_autenticado');
    }

    if (m !== 'GET' && estourou(email)) {
      const r = erro(429, 'muitas_requisicoes'); r.headers.set('retry-after', '30'); return r;
    }
    const eu = await achar(env, email);
    if (!eu) return erro(403, 'sem_acesso', { email });
    if (!eu.ativo) return erro(403, 'inativo', { email });
    const souG = !!eu.gestor, souM = !!eu.motorista;

    // GET /api/boot -> tudo que o app precisa para abrir
    if (m === 'GET' && seg[0] === 'boot' && seg.length === 1) {
      const cut = corte();
      // leituras independentes em paralelo; config e vínculos são lidos uma vez e reaproveitados
      const [cfg, mapa, cv, fechRows] = await Promise.all([cfgGeral(env), mapaEmps(env), cfgVersao(env), env.DB.prepare('SELECT mes FROM fechamentos ORDER BY mes').all()]);
      const all = await usuariosOut(env, mapa);
      let usuarios, config, dias, meses, libs, ped, conferidos;
      const mesHoje = hojeBR().slice(0, 7);
      const [metaPessoal, pagamentos, pagEmp] = await Promise.all([lerMetaPessoal(env, eu.id),
        lerPagamentos(env, souG ? { desde: mesAtras(mesHoje, MESES_PAG - 1) } : { mot: eu.id }),
        lerPagEmp(env, souG ? { desde: mesAtras(mesHoje, MESES_PAG - 1) + '-01' } : { mot: eu.id })]);
      if (souG) {
        usuarios = all; config = cfg;
        conferidos = (await env.DB.prepare('SELECT c.usuario_id mot,c.data,c.versao v FROM conferencias c JOIN dias d ON d.usuario_id=c.usuario_id AND d.data=c.data AND d.atualizado=c.versao WHERE c.data>=?').bind(cut).all()).results;
        [dias, meses, libs, ped] = await Promise.all([
          lerDias(env, { de: cut }),
          env.DB.prepare('SELECT DISTINCT substr(data,1,7) m FROM dias ORDER BY m').all(),
          env.DB.prepare("SELECT * FROM liberacoes WHERE expira>datetime('now') ORDER BY criada DESC").all(),
          // os 200 abertos mais recentes (em ordem cronológica): um motorista não enche a tela do gestor
          env.DB.prepare("SELECT id,mot_id,data,motivo,criado FROM (SELECT id,mot_id,data,motivo,criado FROM pedidos_liberacao WHERE status='aberto' ORDER BY criado DESC, id DESC LIMIT 200) ORDER BY criado, id").all(),
        ]);
      } else {
        const me = all.find((x) => x.id === eu.id);
        usuarios = [{ ...me, email: undefined }];
        // motorista: só as empresas dele; vê a meta de taxa de sucesso, mas não a meta de ganhos
        config = { empresas: cfg.empresas.filter((e) => me.emps.includes(e.id)).map((e) => ({ ...e, metaGanho: 0 })) };
        [dias, meses, libs, ped] = await Promise.all([
          lerDias(env, { mot: eu.id, de: cut }),
          env.DB.prepare('SELECT DISTINCT substr(data,1,7) m FROM dias WHERE usuario_id=? ORDER BY m').bind(eu.id).all(),
          env.DB.prepare("SELECT * FROM liberacoes WHERE (mot_id=? OR mot_id='*') AND expira>datetime('now') ORDER BY criada DESC").bind(eu.id).all(),
          env.DB.prepare("SELECT id,mot_id,data,motivo,criado,status FROM pedidos_liberacao WHERE mot_id=? AND (status='aberto' OR resolvido>datetime('now','-7 day')) ORDER BY criado").bind(eu.id).all(),
        ]);
      }
      meses = meses.results; libs = libs.results; ped = ped.results;
      const fechados = fechRows.results.map((x) => x.mes);
      if (souG) await manutencao(env);
      const [alertaTextos, alertaRespostas, recados, recadosEnviados] = await Promise.all([lerTextos(env, eu.id), souG ? lerRespostas(env, eu.id) : [], souM ? lerRecados(env, eu.id) : [], souG ? lerEnviados(env) : []]);
      // textos da IA que faltam: escritos depois da resposta e mostrados na próxima abertura
      if (env.AI && ctx && ctx.waitUntil && dias.length) ctx.waitUntil((async () => {
        const hoje = hojeBR();
        if (!souG) return escrever(env, eu.id, 'motorista', ALERTAS.motorista({ dias, resp: [], hoje }), { max: 2, dia: hoje });
        const A = ALERTAS.gestor({ dias, usuarios, empresas: config.empresas, resp: alertaRespostas, hoje }), nomes = usuarios.map((u) => u.nome).filter(Boolean).sort((a, b) => b.length - a.length);
        const rs = ALERTAS.resumo({ dias, usuarios, hoje }), lancou = dias.some((d) => d.data === rs.data); // dia sem lançamento não vai para a IA: não há o que ela explicar
        return escrever(env, eu.id, 'gestor', itensGestor(rs, lancou, ALERTAS.desempenho({ dias, usuarios, empresas: config.empresas, hoje }), A), { nomes, max: 4, dia: hoje });
      })().catch((e) => console.error('ia', e && e.message)));
      return J({
        alertaTextos, recados, ...(souG ? { alertaRespostas, recadosEnviados } : {}),
        hoje: hojeBR(), agora: Date.now(), metaPessoal, pagamentos, pagEmp, ...(conferidos ? { conferidos } : {}),
        pedidos: ped.map((x) => ({ id: x.id, mot: x.mot_id, data: x.data, motivo: x.motivo, criado: x.criado, status: x.status || 'aberto' })),
        ...(souG ? {} : { pgEmps: pgForaDoCadastro(cfg.empresas, config.empresas, dias) }),
        eu: uOut(eu, mapa[eu.id]), config, cv, usuarios, desde: cut, meses: meses.map((x) => x.m),
        fechamento: { fechados, liberacoes: libs.map((l) => ({ id: l.id, mot: l.mot_id, escopo: l.escopo, ini: l.ini, fim: l.fim, expira: l.expira })) },
        dias: dias.map((d) => ({ mot: d.mot, data: d.data, dia: d.dia, v: d.atualizado })),
      });
    }

    // GET /api/dias?de=AAAA-MM-DD&ate=AAAA-MM-DD  (meses fora dos últimos 90 dias, sob demanda)
    if (seg[0] === 'dias' && seg.length === 1 && m === 'GET') {
      const de = url.searchParams.get('de') || '', ate = url.searchParams.get('ate') || '';
      if (!dataReal(de) || !dataReal(ate) || ate < de) return erro(400, 'periodo_invalido');
      if ((dUTC(ate) - dUTC(de)) / 864e5 > 400) return erro(400, 'periodo_grande');
      return J({ dias: (await lerDias(env, { de, ate, mot: souG ? '' : eu.id })).map((d) => ({ mot: d.mot, data: d.data, dia: d.dia, v: d.atualizado })) });
    }

    // PUT /api/config  (gestor)
    if (seg[0] === 'config' && seg.length === 1 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const pedido = await corpo(request);
      // corpo vazio ou incompleto não pode apagar todas as empresas
      if (!Array.isArray(pedido.empresas)) return erro(400, 'config_invalida');
      const [antes, atual] = await Promise.all([cfgGeral(env), cfgVersao(env)]), c = cleanConfig(pedido, antes);
      // lista vazia só é aceita enquanto o banco ainda não tem empresas (apagaria empresas, regras e vínculos de todos os motoristas)
      if (!c.empresas.length && antes.empresas.length) return erro(400, 'empresas_vazias');
      // If-Match (opcional): versão da config que o cliente tinha (campo `cv` do boot ou `v` da última gravação). Sem o cabeçalho, grava como sempre.
      const im = String(request.headers.get('if-match') || '').trim().replace(/^W\//, '').replace(/^"|"$/g, '');
      const guarda = im && im !== '*';
      const conflito = () => erro(409, 'conflito_config', { atual: antes, v: atual });
      if (guarda && im !== atual) return conflito();
      const rc = resumoConfig(antes, c), v = novaVersao();
      try {
        await lote(env, [...(guarda ? [guardaCfg(env, im)] : []), ...cmdsConfig(env, c), cmdCfgVersao(env, v),
          ...(rc ? [audCmd(env, eu, { acao: 'config', resumo: 'Empresas: ' + rc, antes, depois: c })] : [])]);
      } catch (e) {
        if (!ehGuarda(e)) throw e;
        return erro(409, 'conflito_config', { atual: await cfgGeral(env), v: await cfgVersao(env) });
      }
      return J({ ok: true, config: c, v });
    }

    // /api/usuarios (gestor)
    if (seg[0] === 'usuarios') {
      if (!souG) return erro(403, 'so_gestor');
      if (m === 'GET' && seg.length === 1) {
        return J({ usuarios: await usuariosOut(env) });
      }
      const campos = async () => {
        const b = await corpo(request);
        const cfg = await cfgGeral(env), ids = cfg.empresas.map((e) => e.id);
        const o = {
          email: String(b.email || '').trim().toLowerCase(),
          nome: String(b.nome || '').trim().slice(0, 60),
          gestor: b.gestor ? 1 : 0, motorista: b.motorista ? 1 : 0,
          veic: String(b.veic || '').trim().slice(0, 40),
          placa: String(b.placa || '').trim().toUpperCase().slice(0, 10),
          emps: (Array.isArray(b.emps) ? b.emps : []).map(idc).filter((x) => ids.includes(x)),
          ativo: b.ativo === false || b.ativo === 0 ? 0 : 1,
        };
        if (!emailOk(o.email)) return { e: erro(400, 'email_invalido') };
        if (!o.gestor && !o.motorista) return { e: erro(400, 'sem_perfil') };
        if (o.motorista && !o.emps.length) return { e: erro(400, 'motorista_sem_empresa') };
        if (!o.nome) o.nome = o.email.split('@')[0];
        return { o };
      };
      if (m === 'POST' && seg.length === 1) {
        const { o, e } = await campos(); if (e) return e;
        if (await env.DB.prepare('SELECT 1 x FROM usuarios WHERE email=?').bind(o.email).first()) return erro(409, 'email_ja_cadastrado');
        const id = novoId();
        try {
          await env.DB.batch([
            env.DB.prepare('INSERT INTO usuarios (id,email,nome,gestor,motorista,veic,placa,ativo) VALUES (?,?,?,?,?,?,?,?)')
              .bind(id, o.email, o.nome, o.gestor, o.motorista, o.veic, o.placa, o.ativo),
            ...cmdsEmps(env, id, o.emps),
            audCmd(env, eu, { acao: 'usuario', alvo: id, resumo: `Cadastrou o usuário ${o.nome} (${perfis(o)})` })]);
        } catch (e) { if (ehUnico(e)) return erro(409, 'email_ja_cadastrado'); throw e; } // duas gravações do mesmo e-mail ao mesmo tempo
        return J({ ok: true, id });
      }
      if (m === 'PUT' && seg.length === 2) {
        const alvo = await env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(seg[1]).first();
        if (!alvo) return erro(404, 'nao_encontrado');
        const { o, e } = await campos(); if (e) return e;
        if (o.email !== alvo.email && await env.DB.prepare('SELECT 1 x FROM usuarios WHERE email=? AND id<>?').bind(o.email, alvo.id).first()) return erro(409, 'email_ja_cadastrado');
        if (alvo.id === eu.id && (!o.gestor || !o.ativo)) return erro(400, 'nao_remover_proprio_gestor');
        if (alvo.gestor && alvo.ativo && (!o.gestor || !o.ativo) && (await gestoresAtivos(env)) <= 1) return erro(400, 'ultimo_gestor');
        const empsAnt = await empsDe(env, alvo.id);
        const ch = [];
        if (alvo.nome !== o.nome) ch.push('nome'); if (alvo.email !== o.email) ch.push('e-mail');
        if (perfis(alvo) !== perfis(o)) ch.push('perfil'); if (!!alvo.ativo !== !!o.ativo) ch.push(o.ativo ? 'reativado' : 'desativado');
        if (JSON.stringify([...empsAnt].sort()) !== JSON.stringify([...o.emps].sort())) ch.push('empresas liberadas');
        if (alvo.veic !== o.veic || alvo.placa !== o.placa) ch.push('veículo/placa');
        try {
          await env.DB.batch([
            // dois gestores se desativando ao mesmo tempo: o segundo lote cai em vez de deixar o sistema sem gestor
            ...(alvo.gestor && alvo.ativo && (!o.gestor || !o.ativo) ? [env.DB.prepare("SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM usuarios WHERE gestor=1 AND ativo=1 AND id<>?) THEN json('versao_mudou') END").bind(alvo.id)] : []),
            env.DB.prepare('UPDATE usuarios SET email=?,nome=?,gestor=?,motorista=?,veic=?,placa=?,ativo=? WHERE id=?')
              .bind(o.email, o.nome, o.gestor, o.motorista, o.veic, o.placa, o.ativo, alvo.id),
            ...cmdsEmps(env, alvo.id, o.emps),
            ...(ch.length ? [audCmd(env, eu, { acao: 'usuario', alvo: alvo.id, resumo: `Alterou o usuário ${o.nome}: ${ch.join(', ')}` })] : [])]);
        } catch (e) { if (ehGuarda(e)) return erro(400, 'ultimo_gestor'); if (ehUnico(e)) return erro(409, 'email_ja_cadastrado'); throw e; }
        return J({ ok: true });
      }
      if (m === 'DELETE' && seg.length === 2) {
        const alvo = await env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(seg[1]).first();
        if (!alvo) return erro(404, 'nao_encontrado');
        if (alvo.id === eu.id) return erro(400, 'nao_remover_proprio_gestor');
        const tem = await env.DB.prepare('SELECT COUNT(*) c FROM dias WHERE usuario_id=?').bind(alvo.id).first();
        if (tem.c > 0) return erro(409, 'tem_registros', { dias: tem.c });
        await env.DB.batch([env.DB.prepare('DELETE FROM usuario_empresas WHERE usuario_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM metas_pessoais WHERE usuario_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM pagamentos WHERE usuario_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM pagamentos_empresa WHERE usuario_id=?').bind(alvo.id),
          // sem chave estrangeira: pedidos e liberações de quem saiu ficariam para sempre na tela do gestor
          env.DB.prepare('DELETE FROM pedidos_liberacao WHERE mot_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM conferencias WHERE usuario_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM aparelhos WHERE usuario_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM alerta_respostas WHERE usuario_id=?1 OR alvo=?1').bind(alvo.id), env.DB.prepare('DELETE FROM alerta_textos WHERE usuario_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM recados WHERE para_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM liberacoes WHERE mot_id=?').bind(alvo.id), env.DB.prepare('DELETE FROM usuarios WHERE id=?').bind(alvo.id),
          audCmd(env, eu, { acao: 'usuario', alvo: alvo.id, resumo: `Excluiu o usuário ${alvo.nome}` })]);
        return J({ ok: true });
      }
    }

    // /api/dias/:motorista/:data
    if (seg[0] === 'dias' && seg.length === 3 && (m === 'PUT' || m === 'DELETE')) {
      const [, mid, data] = seg;
      if (!dataReal(data)) return erro(400, 'data_invalida');
      // ?de=AAAA-MM-DD: o dia mudou de data; grava o novo e apaga o antigo na mesma transação
      const de = m === 'PUT' && url.searchParams.get('de') !== data ? url.searchParams.get('de') || '' : '';
      if (de && !dataReal(de)) return erro(400, 'data_invalida');
      if (!souG && mid !== eu.id) return erro(403, 'so_proprios_dados');
      // leituras independentes em paralelo (dono, bloqueio, dia atual/origem com versão, config e empresas liberadas)
      const ks = de ? [data, de] : [data];
      const [dono, bls, A, O, cfgL, permitidas] = await Promise.all([
        env.DB.prepare('SELECT * FROM usuarios WHERE id=?').bind(mid).first(),
        Promise.all(ks.map((k) => bloqueado(env, eu, mid, k))),
        lerDiaV(env, mid, data),
        de ? lerDiaV(env, mid, de) : null,
        m === 'PUT' ? cfgGeral(env) : null,
        m === 'PUT' ? empsDe(env, mid) : null,
      ]);
      if (!dono) return erro(404, 'motorista_inexistente');
      if (!dono.motorista) return erro(400, 'usuario_nao_e_motorista');
      // dia que ainda não chegou não se lança (excluir continua permitido)
      // (PERMITIR_DATA_FUTURA só existe nos testes antigos, escritos com relógio fixo; em produção não é definida)
      if (m === 'PUT' && data > hojeBR() && !env.PERMITIR_DATA_FUTURA) return erro(400, 'data_futura');
      for (const [i, k] of ks.entries()) if (bls[i]) return erro(403, bls[i], { data: k });
      let antigo = A.dia;
      const origem = O ? O.dia : null;
      if (origem && antigo) return erro(409, 'data_ocupada', { data });
      // ?v=: versão do dia em que o aparelho se baseou ('0' = não existia). Sem ?v (app antigo) segue como antes.
      // Em PUT, dia que já existe exige ?v (web e app sempre enviam): sem ele não dá para saber se o aparelho viu a última versão, então é conflito.
      // Dia novo sem ?v continua permitido (restaurar uma exclusão, importação). Em DELETE, ?v continua opcional.
      const base = url.searchParams.get('v');
      const existe = !!(origem || antigo);
      const atual = de ? (origem || base !== null ? O.v : A.v) : A.v;
      const mudou = base === null ? (m === 'PUT' && existe) : base !== atual;
      const conflito = () => erro(409, 'conflito', { data: de || data, atual: origem || antigo, v: atual });
      if (origem) antigo = origem;
      // a versão é conferida de novo dentro da transação: duas gravações ao mesmo tempo não passam as duas
      const guarda = (k, v) => guardaDia(env, mid, k, v);
      // sem ?v o dia não existia (senão já seria conflito): a guarda garante que ninguém o criou entre a leitura e a gravação
      const guardas = base === null ? (m === 'PUT' ? [guarda(data, '0')] : []) : de ? [guarda(de, base), guarda(data, '0')] : [guarda(data, base)];
      const gravar = async (cmds) => {
        try { await env.DB.batch([...guardas, ...cmds]); return true; }
        catch (e) { if (ehGuarda(e)) return false; throw e; }
      };
      const perdeu = async (dia) => {
        const [agora, v] = await lerDiaV(env, mid, data).then((x) => [x.dia, x.v]);
        if (dia && agora && estavel(semDesp(agora)) === estavel(dia)) return J({ ok: true, dia, v });
        const o = de ? await lerDiaV(env, mid, de) : null;
        return erro(409, 'conflito', { data: de || data, atual: o ? o.dia : agora, v: o ? o.v : v });
      };
      if (m === 'DELETE') {
        if (mudou && antigo) return conflito();
        if (antigo) {
          const feito = await gravar([
            ...cmdApagarDia(env, mid, data),
            audCmd(env, eu, { acao: 'dia', alvo: mid, data, resumo: resumoDia(antigo, null), antes: semDesp(antigo) }),
          ]);
          if (!feito) return perdeu(null);
        }
        return J({ ok: true, v: '0' });
      }
      const cfg = cfgL;
      // "Desfazer" uma exclusão: o motorista recupera o preço e o bônus que o registro tinha
      let apagado = null;
      if (!antigo && !souG) {
        const x = await env.DB.prepare("SELECT antes FROM auditoria WHERE alvo_id=? AND data=? AND por_id=? AND acao='dia' AND depois IS NULL AND em>=datetime('now','-10 minutes') ORDER BY id DESC LIMIT 1")
          .bind(mid, data, eu.id).first();
        try { apagado = x && x.antes ? JSON.parse(x.antes) : null; } catch { apagado = null; }
      }
      const referencia = antigo || apagado;
      const pedido = await corpo(request);
      if (horarioRuim(pedido.rotas)) return erro(400, 'horario_invalido');
      const dia = cleanDia(pedido, dono, { data, E: cfg.empresas, antigo: referencia, restringe: !souG });
      if (!dia.rotas.length) return erro(400, 'sem_rotas');
      if (dia.hr > 24) return erro(400, 'jornada_impossivel');
      if (mudou) {
        // reenvio do que já foi gravado (a resposta se perdeu no caminho): não é conflito
        const G = de ? await lerDiaV(env, mid, data) : { dia: antigo, v: A.v };
        if (!(G.dia && (!de || !origem) && estavel(semDesp(G.dia)) === estavel(dia))) return conflito();
        return J({ ok: true, dia, v: G.v });
      }
      // empresa precisa estar liberada ao motorista (ou já constar no registro salvo)
      const existentes = cfg.empresas.map((e) => e.id);
      const jaTinha = referencia ? (referencia.rotas || []).map((r) => r.emp) : [];
      for (const r of dia.rotas) {
        if (!existentes.includes(r.emp) && !jaTinha.includes(r.emp)) return erro(400, 'empresa_invalida', { emp: r.emp });
        if (!permitidas.includes(r.emp) && !jaTinha.includes(r.emp)) return erro(403, 'empresa_nao_liberada', { emp: r.emp });
      }
      const versao = novaVersao();
      const cmds = [...(origem ? cmdApagarDia(env, mid, de) : []), ...cmdsDias(env, [{ id: mid, data, dia }], versao)];
      if (origem || estavel(semDesp(antigo)) !== estavel(dia)) {
        const resumo = origem ? `Mudou o dia de ${dbr(de)} para ${dbr(data)}. ${resumoDia(antigo, dia)}` : resumoDia(antigo, dia);
        cmds.push(audCmd(env, eu, { acao: 'dia', alvo: mid, data, resumo, antes: semDesp(antigo), depois: dia }));
      }
      if (!(await gravar(cmds))) return perdeu(dia);
      return J({ ok: true, dia, v: versao });
    }

    // PUT /api/meta-pessoal  { mes, pt, pv }  (o próprio usuário, motorista ou gestor)
    if (seg[0] === 'meta-pessoal' && seg.length === 1 && m === 'PUT') {
      const b = await corpo(request), num = (x) => (x == null || x === '' ? 0 : typeof x === 'boolean' || !isFinite(+x) ? NaN : +x);
      const mes = num(b.mes), pv = num(b.pv), pt = b.pt == null || b.pt === '' ? 'sem' : String(b.pt);
      if (isNaN(mes) || isNaN(pv)) return erro(400, 'meta_invalida');
      if (!['sem', 'mes'].includes(pt)) return erro(400, 'periodo_invalido');
      if (mes < 0 || mes > 1e6) throw new ValorInvalido('mes', `Meta mensal: ${mes} fora do permitido (0 a 1000000)`);
      if (pv < 0 || pv > 100000) throw new ValorInvalido('pv', `Meta de pacotes: ${pv} fora do permitido (0 a 100000)`);
      const meta = { mes: Math.round(mes * 100) / 100, pt, pv: Math.round(pv) };
      await lote(env, [cmdMetaPessoal(env, eu.id, meta)]);
      return J({ ok: true, ...meta });
    }

    // PUT /api/pagamentos  { mot, mes:'AAAA-MM', q:1|2, pago:true|false, valor? }  (gestor)
    if (seg[0] === 'pagamentos' && seg.length === 1 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), mot = String(b.mot || ''), mes = String(b.mes || ''), q = b.q;
      if (!MES_OK.test(mes)) return erro(400, 'mes_invalido');
      if (q !== 1 && q !== 2) return erro(400, 'quinzena_invalida');
      if (typeof b.pago !== 'boolean') return erro(400, 'pago_invalido');
      if (mes > hojeBR().slice(0, 7)) return erro(400, 'mes_futuro');
      const d = await env.DB.prepare('SELECT nome FROM usuarios WHERE id=? AND motorista=1').bind(mot).first();
      if (!d) return erro(400, 'motorista_inexistente');
      const vp = b.pago ? valorPago(b.valor) : { v: null };
      if (vp.e) return vp.e;
      const ant = (await lerPagamentos(env, { mot, mes })).find((x) => x.q === q) || null;
      const dt = mes + (q === 1 ? '-01' : '-16');
      const aud = (a, p) => audCmd(env, eu, { acao: 'pagamento', alvo: mot, data: dt, resumo: resumoPag(d.nome, mes, q, a, p), antes: a, depois: p });
      if (!b.pago) {
        if (ant) await lote(env, [env.DB.prepare('DELETE FROM pagamentos WHERE usuario_id=? AND mes=? AND q=?').bind(mot, mes, q), aud(ant, null)]);
      } else if (!ant) {
        if (await soPorEmpresa(env, [mot], mes, q)) return erro(409, 'pagamento_por_empresa', { msg: MSG_POR_EMPRESA });
        await lote(env, [...cmdsPagamentos(env, [{ mot, mes, q, valor: vp.v, em: new Date().toISOString().replace('T', ' ').slice(0, 19), por: eu.id }]),
          aud(null, { mot, mes, q, valor: vp.v, por: eu.id })]);
        await avisa([mot], msgPago(mes, q));
      } else if (b.valor !== undefined && vp.v !== ant.valor) {
        // valor novo/alterado: regrava (quem e quando passam a ser desta gravação); sem `valor` no pedido, repetir "pago" não muda nada
        await lote(env, [...cmdsPagamentos(env, [{ mot, mes, q, valor: vp.v, em: new Date().toISOString().replace('T', ' ').slice(0, 19), por: eu.id }]),
          aud(ant, { mot, mes, q, valor: vp.v, por: eu.id })]);
      }
      return J({ ok: true, pagamentos: await lerPagamentos(env, { mot, mes }) });
    }

    // PUT /api/pagamentos/lote  { mes, q, itens: [{ mot, valor? }] }  (gestor): marca vários como pagos numa só transação; quem já estava pago não muda
    if (seg[0] === 'pagamentos' && seg[1] === 'lote' && seg.length === 2 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), mes = String(b.mes || ''), q = b.q, itens = Array.isArray(b.itens) ? b.itens : [];
      if (!MES_OK.test(mes)) return erro(400, 'mes_invalido');
      if (q !== 1 && q !== 2) return erro(400, 'quinzena_invalida');
      if (mes > hojeBR().slice(0, 7)) return erro(400, 'mes_futuro');
      if (!itens.length || itens.length > 100) return erro(400, 'pago_invalido');
      const [us, atuais] = await Promise.all([env.DB.prepare('SELECT id,nome FROM usuarios WHERE motorista=1').all(), lerPagamentos(env, { mes })]);
      const nomes = new Map(us.results.map((u) => [u.id, u.nome])), ja = new Set(atuais.filter((x) => x.q === q).map((x) => x.mot)), novos = new Map();
      for (const x of itens) {
        const mot = String((x && x.mot) || ''); if (!nomes.has(mot)) return erro(400, 'motorista_inexistente');
        const vp = valorPago(x.valor); if (vp.e) return vp.e;
        if (!ja.has(mot)) novos.set(mot, vp.v);
      }
      const em = new Date().toISOString().replace('T', ' ').slice(0, 19), L = [...novos].map(([mot, valor]) => ({ mot, mes, q, valor, em, por: eu.id }));
      if (L.length) {
        if (await soPorEmpresa(env, L.map((x) => x.mot), mes, q)) return erro(409, 'pagamento_por_empresa', { msg: MSG_POR_EMPRESA });
        await lote(env, [...cmdsPagamentos(env, L), ...L.map((x) => { const p = { mot: x.mot, mes, q, valor: x.valor, por: eu.id }; return audCmd(env, eu, { acao: 'pagamento', alvo: x.mot, data: mes + (q === 1 ? '-01' : '-16'), resumo: resumoPag(nomes.get(x.mot), mes, q, null, p), depois: p }); })]);
        await avisa(L.map((x) => x.mot), msgPago(mes, q));
      }
      return J({ ok: true, marcados: L.length, pagamentos: await lerPagamentos(env, { mes }) });
    }

    // PUT /api/pagamentos/empresa  { pago, itens: [{ mot, emp, ini, fim, bruto?, valor?, mais?, antes?, alterar? }] }  (gestor): baixa por empresa e período, tudo ou nada.
    // bruto = ganho dos dias que o gestor viu ao marcar: o que entrar depois continua a pagar. `mais` completa uma baixa com essa diferença.
    // Repetir "pago" não muda nem avisa de novo; com `valor` diferente, regrava o valor (a data do pagamento fica)
    if (seg[0] === 'pagamentos' && seg[1] === 'empresa' && seg.length === 2 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), itens = Array.isArray(b.itens) ? b.itens : [], hoje = hojeBR();
      if (typeof b.pago !== 'boolean' || !itens.length || itens.length > 100) return erro(400, 'pago_invalido');
      const [us, cfg, atuais] = await Promise.all([env.DB.prepare('SELECT id,nome FROM usuarios').all(), cfgGeral(env), lerPagEmp(env)]); // quem deixou de ser motorista ainda pode ter dias a receber
      const nomes = new Map(us.results.map((u) => [u.id, u.nome])), E = new Map(cfg.empresas.map((e) => [e.id, e.nome])), ch = (x) => [x.mot, x.emp, x.ini, x.fim].join('|');
      const ja = new Map(atuais.map((x) => [ch(x), x])), muda = new Map(), em = new Date().toISOString().replace('T', ' ').slice(0, 19);
      for (const i of itens) {
        const x = { mot: String((i && i.mot) || ''), emp: String((i && i.emp) || ''), ini: String((i && i.ini) || ''), fim: String((i && i.fim) || '') };
        if (!nomes.has(x.mot)) return erro(400, 'motorista_inexistente');
        if (!dataReal(x.ini) || !dataReal(x.fim) || x.fim < x.ini || (dUTC(x.fim) - dUTC(x.ini)) / 864e5 > 61) return erro(400, 'periodo_invalido');
        if (!E.has(x.emp)) { // empresa apagada, ou rota antiga sem empresa: vale se o motorista tem dias com ela
          const r = await env.DB.prepare('SELECT emp_nome n FROM dia_rotas WHERE usuario_id=? AND emp_id=? LIMIT 1').bind(x.mot, x.emp).first();
          if (!r && !ja.has(ch(x))) return erro(400, 'empresa_inexistente'); E.set(x.emp, (r && r.n) || 'Outra empresa');
        }
        const ant = ja.get(ch(x)) || null;
        if (!b.pago) { if (ant) muda.set(ch(x), { ...x, ant }); continue; }
        if (x.fim > hoje) return erro(400, 'periodo_aberto');
        const vp = valorPago(i.valor), vb = brutoPago(i.bruto), vm = valorPago(i.mais); if (vp.e || vb.e || vm.e) return (vp.e || vb.e || vm.e);
        if (!ant) { if (vm.v != null || i.alterar) return erro(409, 'pagamento_mudou'); muda.set(ch(x), { ...x, ant, avisa: true, novo: { ...x, valor: vp.v, bruto: vb.v, em, por: eu.id } }); continue; }
        if (vm.v != null) { // completa: só se o bruto cresceu desde a baixa (repetir o pedido não soma de novo)
          if (ant.bruto == null || vb.v == null || vb.v - ant.bruto < 0.005) continue;
          if (Math.abs((+i.antes || 0) - ant.bruto) >= 0.005) return erro(409, 'pagamento_mudou'); // outro gestor já completou parte: a diferença que este viu não vale mais
          const dif = Math.round((vb.v - ant.bruto) * 100) / 100, valor = ant.valor == null && vm.v === dif ? null : Math.round(((ant.valor == null ? ant.bruto : ant.valor) + vm.v) * 100) / 100;
          muda.set(ch(x), { ...x, ant, avisa: true, novo: { ...x, valor, bruto: vb.v, em: ant.em, por: eu.id } });
        } else if (i.valor !== undefined && vp.v !== ant.valor) muda.set(ch(x), { ...x, ant, novo: { ...x, valor: vp.v, bruto: ant.bruto, em: ant.em, por: eu.id } });
      }
      const L = [...muda.values()], novos = L.filter((x) => x.avisa);
      if (L.length) await lote(env, [
        ...(b.pago ? cmdsPagEmp(env, L.map((x) => x.novo)) : L.map((x) => env.DB.prepare('DELETE FROM pagamentos_empresa WHERE usuario_id=? AND empresa_id=? AND ini=? AND fim=?').bind(x.mot, x.emp, x.ini, x.fim))),
        ...L.map((x) => audCmd(env, eu, { acao: 'pagamento', alvo: x.mot, data: x.ini, antes: x.ant, depois: x.novo || null,
          resumo: `${!x.novo ? 'Desfez o pagamento' : x.ant ? 'Alterou o pagamento' : 'Marcou como pago'}: ${nomes.get(x.mot)}, ${E.get(x.emp)}, ${CALC.nomePeriodo(x.ini, x.fim)}${x.novo && x.novo.valor != null ? ' (' + brl(x.novo.valor) + ')' : ''}` }))]);
      for (const mot of new Set(novos.map((x) => x.mot))) await avisa([mot], msgPagoEmp(novos.filter((x) => x.mot === mot), E));
      return J({ ok: true, marcados: L.length, pagEmp: await lerPagEmp(env, { desde: mesAtras(hoje.slice(0, 7), MESES_PAG - 1) + '-01' }) });
    }

    // ---- notificações: cada um registra os próprios aparelhos ----
    // GET /api/avisos -> chave do navegador e se o envio para o app está configurado
    if (seg[0] === 'avisos' && seg.length === 1 && m === 'GET') {
      const n0 = (await env.DB.prepare('SELECT COUNT(*) c FROM aparelhos WHERE usuario_id=?').bind(eu.id).first()).c;
      return J({ chave: await chavePublica(env), app: !!contaFcm(env), aparelhos: n0 });
    }
    // POST /api/avisos  { tipo:'web', destino, p256dh, auth } | { tipo:'fcm', destino }
    if (seg[0] === 'avisos' && seg.length === 1 && m === 'POST') {
      const b = await corpo(request), tipo = b.tipo, destino = String(b.destino || '');
      if (tipo === 'web' ? !(destinoWebOk(destino) && chaveOk(b.p256dh, 65) && chaveOk(b.auth, 16)) : !(tipo === 'fcm' && /^[\w:-]{20,600}$/.test(destino))) return erro(400, 'aparelho_invalido');
      const id = await idAparelho(destino); // o mesmo aparelho em outra conta passa para a conta atual
      await env.DB.batch([
        env.DB.prepare("INSERT INTO aparelhos (id,usuario_id,tipo,destino,p256dh,auth,visto) VALUES (?,?,?,?,?,?,datetime('now')) ON CONFLICT(id) DO UPDATE SET usuario_id=excluded.usuario_id,p256dh=excluded.p256dh,auth=excluded.auth,visto=excluded.visto")
          .bind(id, eu.id, tipo, destino, tipo === 'web' ? b.p256dh : '', tipo === 'web' ? b.auth : ''),
        env.DB.prepare(`DELETE FROM aparelhos WHERE usuario_id=? AND id<>? AND id NOT IN (SELECT id FROM aparelhos WHERE usuario_id=? ORDER BY visto DESC, id LIMIT ${MAX_APARELHOS})`).bind(eu.id, id, eu.id),
      ]);
      return J({ ok: true });
    }
    // DELETE /api/avisos  { destino }: este aparelho deixa de receber
    if (seg[0] === 'avisos' && seg.length === 1 && m === 'DELETE') {
      const b = await corpo(request);
      await env.DB.prepare('DELETE FROM aparelhos WHERE id=? AND usuario_id=?').bind(await idAparelho(String(b.destino || '')), eu.id).run();
      return J({ ok: true });
    }
    // POST /api/avisos/teste: envia um aviso para os aparelhos de quem pediu
    if (seg[0] === 'avisos' && seg[1] === 'teste' && seg.length === 2 && m === 'POST') {
      const r = await avisar(env, [eu.id], { titulo: 'Space Logistics', texto: 'As notificações estão funcionando.', ir: 'inicio', tag: 'teste' });
      return J({ ok: r.ok > 0, enviados: r.ok, falhas: r.falha });
    }

    // POST /api/recados  { id, para: [motorista], texto }  (gestor): `id` é do aparelho; reenviar o mesmo não duplica
    if (seg[0] === 'recados' && seg.length === 1 && m === 'POST') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), id = String(b.id || ''), para = [...new Set((Array.isArray(b.para) ? b.para : []).map(String))];
      const texto = typeof b.texto === 'string' ? b.texto.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '';
      if (!/^[\w-]{8,60}$/.test(id)) return erro(400, 'recado_invalido');
      if (!texto || texto.length > 300) return erro(400, 'recado_texto');
      if (!para.length || para.length > 30) return erro(400, 'recado_destino');
      const U = (await env.DB.prepare(`SELECT id,nome FROM usuarios WHERE motorista=1 AND ativo=1 AND id IN (${para.map(() => '?').join(',')})`).bind(...para).all()).results;
      if (U.length !== para.length) return erro(400, 'motorista_inexistente');
      const ja = await env.DB.prepare('SELECT 1 x FROM recados WHERE lote=? LIMIT 1').bind(id).first();
      if (ja) return J({ ok: true, repetido: true, semAviso: [], recadosEnviados: await lerEnviados(env) });
      const de = eu.nome || 'Gestor';
      await lote(env, [...U.map((u) => env.DB.prepare('INSERT OR IGNORE INTO recados (lote,para_id,de_id,de_nome,texto) VALUES (?,?,?,?,?)').bind(id, u.id, eu.id, de, texto)),
        ...U.map((u) => audCmd(env, eu, { acao: 'recado', alvo: u.id, resumo: `Enviou a mensagem: ${texto.slice(0, 200)}` }))]);
      // espera o envio: o gestor precisa saber quem não recebeu a notificação (a mensagem fica no app do mesmo jeito)
      const R = await Promise.all(U.map(async (u) => ({ id: u.id, ok: (await avisar(env, [u.id], { titulo: `Mensagem de ${de}`, texto, ir: 'recado', tag: 'recado-' + id })).ok > 0 })));
      return J({ ok: true, semAviso: R.filter((x) => !x.ok).map((x) => x.id), recadosEnviados: await lerEnviados(env) });
    }
    // PUT /api/recados/:id/lido  (motorista que recebeu)
    if (seg[0] === 'recados' && seg[2] === 'lido' && seg.length === 3 && m === 'PUT') {
      const r = await env.DB.prepare("UPDATE recados SET lido=COALESCE(lido,datetime('now')) WHERE lote=? AND para_id=? RETURNING lido").bind(seg[1], eu.id).first();
      return r ? J({ ok: true, lido: r.lido }) : erro(404, 'nao_encontrado');
    }
    // DELETE /api/recados/:id  (gestor): apaga para todos os destinatários
    if (seg[0] === 'recados' && seg.length === 2 && m === 'DELETE') {
      if (!souG) return erro(403, 'so_gestor');
      const x = await env.DB.prepare('SELECT texto FROM recados WHERE lote=? LIMIT 1').bind(seg[1]).first();
      if (x) await lote(env, [env.DB.prepare('DELETE FROM recados WHERE lote=?').bind(seg[1]), audCmd(env, eu, { acao: 'recado', resumo: `Apagou a mensagem: ${x.texto.slice(0, 200)}` })]);
      return J({ ok: true, recadosEnviados: await lerEnviados(env) });
    }

    // PUT /api/alertas  { chave, tipo, alvo, resp: 'resolvido' | 'inutil' | '', motivo? }  (gestor): '' desfaz a resposta
    if (seg[0] === 'alertas' && seg.length === 1 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), t = (x, n) => (typeof x === 'string' && x.length > 0 && x.length <= n ? x : ''), chave = t(b.chave, 120), tipo = t(b.tipo, 30), alvo = t(b.alvo, 60), motivo = b.motivo == null ? '' : String(b.motivo);
      if (!chave || !['resolvido', 'inutil', ''].includes(b.resp) || (b.resp && (!/^[a-z_]+$/.test(tipo) || !alvo || !chave.startsWith(tipo + '|')))) return erro(400, 'alerta_invalido');
      if (motivo && !ALERTAS.nomeMotivo(motivo)) return erro(400, 'motivo_invalido');
      if (!b.resp) await env.DB.prepare('DELETE FROM alerta_respostas WHERE usuario_id=? AND chave=?').bind(eu.id, chave).run();
      else await env.DB.prepare("INSERT INTO alerta_respostas (usuario_id,chave,tipo,alvo,resp,motivo,em) VALUES (?,?,?,?,?,?,datetime('now')) ON CONFLICT(usuario_id,chave) DO UPDATE SET resp=excluded.resp,motivo=excluded.motivo,em=excluded.em")
        .bind(eu.id, chave, tipo, alvo, b.resp, b.resp === 'resolvido' ? motivo : '').run();
      return J({ ok: true, respostas: await lerRespostas(env, eu.id) });
    }

    // PUT /api/conferencias  { mot, data, v, ok }  (gestor): o dia fora do padrão foi conferido (ok) ou volta para a lista (ok=false)
    if (seg[0] === 'conferencias' && seg.length === 1 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), mot = String(b.mot || ''), data = String(b.data || '');
      if (!dataReal(data)) return erro(400, 'data_invalida');
      if (typeof b.ok !== 'boolean') return erro(400, 'conferencia_invalida');
      const d = await env.DB.prepare('SELECT d.atualizado v,u.nome FROM dias d JOIN usuarios u ON u.id=d.usuario_id WHERE d.usuario_id=? AND d.data=?').bind(mot, data).first();
      if (!d) return erro(404, 'nao_encontrado');
      if (b.ok && String(b.v || '') !== d.v) return erro(409, 'conflito', { data, v: d.v }); // o dia mudou depois que o gestor olhou
      const ja = await env.DB.prepare('SELECT versao FROM conferencias WHERE usuario_id=? AND data=?').bind(mot, data).first();
      if (b.ok ? !(ja && ja.versao === d.v) : !!ja) {
        await env.DB.batch([b.ok
          ? env.DB.prepare("INSERT INTO conferencias (usuario_id,data,versao,por_id,em) VALUES (?,?,?,?,datetime('now')) ON CONFLICT(usuario_id,data) DO UPDATE SET versao=excluded.versao,por_id=excluded.por_id,em=excluded.em").bind(mot, data, d.v, eu.id)
          : env.DB.prepare('DELETE FROM conferencias WHERE usuario_id=? AND data=?').bind(mot, data),
        audCmd(env, eu, { acao: 'conferir', alvo: mot, data, resumo: `${b.ok ? 'Conferiu' : 'Voltou para conferência'} o dia ${dbr(data)} de ${d.nome}` })]);
      }
      return J({ ok: true });
    }

    // ---- fechamento de mês e liberações (gestor) ----
    // PUT /api/fechamento/:mes  { fechado: true|false }
    if (seg[0] === 'fechamento' && seg.length === 2 && m === 'PUT') {
      if (!souG) return erro(403, 'so_gestor');
      const mes = seg[1];
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return erro(400, 'mes_invalido');
      const b = await corpo(request), fechar = b.fechado !== false;
      const nome = mes.slice(5) + '/' + mes.slice(0, 4);
      if (fechar) {
        await env.DB.batch([env.DB.prepare("INSERT OR REPLACE INTO fechamentos (mes,por_id,em) VALUES (?,?,datetime('now'))").bind(mes, eu.id),
          audCmd(env, eu, { acao: 'fechar', data: mes + '-01', resumo: `Fechou o mês ${nome}` })]);
      } else {
        await env.DB.batch([env.DB.prepare('DELETE FROM fechamentos WHERE mes=?').bind(mes),
          audCmd(env, eu, { acao: 'reabrir', data: mes + '-01', resumo: `Reabriu o mês ${nome}` })]);
      }
      return J({ ok: true });
    }
    // POST /api/pedidos  { data, motivo }  (motorista pede ao gestor a liberação de um dia bloqueado)
    if (seg[0] === 'pedidos' && seg.length === 1 && m === 'POST') {
      if (!souM) return erro(403, 'so_motorista');
      const b = await corpo(request), data = String(b.data || ''), motivo = String(b.motivo || '').trim().slice(0, 200);
      if (!dataReal(data)) return erro(400, 'data_invalida');
      if (!(await bloqueado(env, eu, eu.id, data))) return erro(400, 'nao_precisa_de_liberacao');
      if (motivo.length < 3) return erro(400, 'motivo_obrigatorio');
      const jaTem = await env.DB.prepare("SELECT id FROM pedidos_liberacao WHERE mot_id=? AND data=? AND status='aberto'").bind(eu.id, data).first();
      if (jaTem) return J({ ok: true, id: jaTem.id, repetido: true });
      if ((await env.DB.prepare("SELECT COUNT(*) c FROM pedidos_liberacao WHERE mot_id=? AND status='aberto'").bind(eu.id).first()).c >= MAX_PEDIDOS_ABERTOS) return erro(429, 'muitos_pedidos', { max: MAX_PEDIDOS_ABERTOS });
      const id = novoId();
      try {
        await env.DB.batch([env.DB.prepare('INSERT INTO pedidos_liberacao (id,mot_id,data,motivo) VALUES (?,?,?,?)').bind(id, eu.id, data, motivo),
          audCmd(env, eu, { acao: 'pedir_liberacao', alvo: eu.id, data, resumo: `Pediu liberação do dia ${dbr(data)}${motivo ? ': ' + motivo : ''}` })]);
      } catch (e) {
        if (!ehUnico(e)) throw e; // dois envios ao mesmo tempo: o outro venceu, devolve o pedido dele
        const x = await env.DB.prepare("SELECT id FROM pedidos_liberacao WHERE mot_id=? AND data=? AND status='aberto'").bind(eu.id, data).first();
        return J({ ok: true, id: x ? x.id : id, repetido: true });
      }
      await avisa(async () => (await idsGestores(env)).filter((g) => g !== eu.id), { titulo: 'Pedido de liberação', texto: `${eu.nome || 'Um motorista'} pediu para editar o dia ${dbr(data)}.`, ir: 'pendencias', tag: 'pedido-' + id });
      return J({ ok: true, id });
    }
    // POST /api/pedidos/lote  { ids: [], acao: 'liberar' | 'recusar' }  (gestor): responde vários de uma vez, numa só transação
    if (seg[0] === 'pedidos' && seg[1] === 'lote' && seg.length === 2 && m === 'POST') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), acao = String(b.acao || ''), ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))];
      if (!['liberar', 'recusar'].includes(acao)) return erro(400, 'acao_invalida');
      if (!ids.length || ids.length > 50) return erro(400, 'pedido_inexistente');
      const P = (await env.DB.prepare(`SELECT p.*,u.nome FROM pedidos_liberacao p LEFT JOIN usuarios u ON u.id=p.mot_id WHERE p.status='aberto' AND p.id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results;
      if (!P.length) return erro(404, 'pedido_inexistente');
      const cmds = [];
      for (const pd of P) {
        if (acao === 'liberar') cmds.push(...(await cmdsLiberar(env, eu, pd.mot_id, pd.nome || 'motorista', 'dia', pd.data)).cmds);
        else cmds.push(env.DB.prepare("UPDATE pedidos_liberacao SET status='recusado',resolvido=datetime('now') WHERE id=?").bind(pd.id),
          audCmd(env, eu, { acao: 'recusar_pedido', alvo: pd.mot_id, data: pd.data, resumo: `Recusou o pedido de liberação do dia ${dbr(pd.data)}` }));
      }
      await lote(env, cmds);
      const por = {}; P.forEach((pd) => { (por[pd.mot_id] || (por[pd.mot_id] = [])).push(pd.data); });
      for (const [mot, D] of Object.entries(por)) await avisa([mot], msgPedido(acao, D.sort()));
      return J({ ok: true, respondidos: P.length });
    }
    // POST /api/pedidos/:id  { acao: 'liberar' | 'recusar' }
    if (seg[0] === 'pedidos' && seg.length === 2 && m === 'POST') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), acao = String(b.acao || '');
      if (!['liberar', 'recusar'].includes(acao)) return erro(400, 'acao_invalida');
      const pd = await env.DB.prepare("SELECT * FROM pedidos_liberacao WHERE id=? AND status='aberto'").bind(seg[1]).first();
      if (!pd) return erro(404, 'pedido_inexistente');
      const mot = await env.DB.prepare('SELECT nome FROM usuarios WHERE id=?').bind(pd.mot_id).first();
      if (acao === 'recusar') {
        await env.DB.batch([env.DB.prepare("UPDATE pedidos_liberacao SET status='recusado',resolvido=datetime('now') WHERE id=?").bind(pd.id),
          audCmd(env, eu, { acao: 'recusar_pedido', alvo: pd.mot_id, data: pd.data, resumo: `Recusou o pedido de liberação do dia ${dbr(pd.data)}` })]);
        await avisa([pd.mot_id], msgPedido('recusar', [pd.data]));
        return J({ ok: true });
      }
      const L = await cmdsLiberar(env, eu, pd.mot_id, (mot && mot.nome) || 'motorista', 'dia', pd.data);
      await env.DB.batch(L.cmds);
      await avisa([pd.mot_id], msgPedido('liberar', [pd.data]));
      return J({ ok: true, ini: L.ini, fim: L.fim, id: L.id });
    }
    // GET /api/saude (gestor): confere banco, esquema e volume de dados
    if (seg[0] === 'saude' && seg.length === 1 && m === 'GET') {
      if (!souG) return erro(403, 'so_gestor');
      const t0 = Date.now();
      const cols = (await env.DB.prepare('PRAGMA table_info(dias)').all()).results.map((c) => c.name);
      const cont = {};
      for (const t of ['usuarios', 'empresas', 'dias', 'dia_rotas', 'auditoria', 'liberacoes', 'pedidos_liberacao', 'metas_pessoais', 'pagamentos', 'pagamentos_empresa', 'conferencias']) cont[t] = (await env.DB.prepare(`SELECT COUNT(*) c FROM ${t}`).first()).c;
      return J({ ok: true, banco_ms: Date.now() - t0, esquema: { dias_sem_json: !cols.includes('json'), dias_sem_km: !cols.includes('km') }, linhas: cont, hoje: hojeBR(), versao: 'api-3' });
    }
    // POST /api/liberacoes  { mot: id | '*', escopo: dia|semana|mes, data }
    if (seg[0] === 'liberacoes' && seg.length === 1 && m === 'POST') {
      if (!souG) return erro(403, 'so_gestor');
      const b = await corpo(request), escopo = String(b.escopo || ''), data = String(b.data || ''), mot = String(b.mot || '');
      if (!['dia', 'semana', 'mes'].includes(escopo)) return erro(400, 'escopo_invalido');
      if (!dataReal(data)) return erro(400, 'data_invalida');
      let nome = 'todos os motoristas';
      if (mot !== '*') {
        const d = await env.DB.prepare('SELECT nome FROM usuarios WHERE id=? AND motorista=1').bind(mot).first();
        if (!d) return erro(400, 'motorista_inexistente');
        nome = d.nome;
      }
      const L = await cmdsLiberar(env, eu, mot, nome, escopo, data), { ini, fim, id } = L;
      // quem tinha pedido aberto no período é avisado, como quando o gestor responde ao pedido
      const abertos = (await env.DB.prepare("SELECT mot_id,data FROM pedidos_liberacao WHERE status='aberto' AND data>=?1 AND data<=?2 AND (?3='*' OR mot_id=?3) ORDER BY data").bind(ini, fim, mot).all()).results, por = {};
      for (const x of abertos) (por[x.mot_id] = por[x.mot_id] || []).push(x.data);
      await env.DB.batch(L.cmds);
      for (const [quem, D] of Object.entries(por)) await avisa([quem], msgPedido('liberar', D));
      return J({ ok: true, id, ini, fim, ...(L.repetido ? { repetido: true } : {}) });
    }
    // DELETE /api/liberacoes/:id
    if (seg[0] === 'liberacoes' && seg.length === 2 && m === 'DELETE') {
      if (!souG) return erro(403, 'so_gestor');
      const l = await env.DB.prepare('SELECT * FROM liberacoes WHERE id=?').bind(seg[1]).first();
      if (l) {
        await env.DB.batch([env.DB.prepare('DELETE FROM liberacoes WHERE id=?').bind(l.id),
          audCmd(env, eu, { acao: 'revogar', alvo: l.mot_id === '*' ? null : l.mot_id, data: l.ini, resumo: `Revogou a liberação de ${dbr(l.ini)} a ${dbr(l.fim)}` })]);
      }
      return J({ ok: true });
    }

    // GET /api/auditoria?mot=&data=&antes=&limite=  (gestor)
    if (seg[0] === 'auditoria' && seg.length === 1 && m === 'GET') {
      if (!souG) return erro(403, 'so_gestor');
      const mot = url.searchParams.get('mot') || '', data = url.searchParams.get('data') || '', antes = +url.searchParams.get('antes') || 0;
      const lim = Math.min(200, Math.max(1, +url.searchParams.get('limite') || 50));
      const w = [], a = [];
      if (mot) { w.push('alvo_id=?'); a.push(mot); }
      if (data) { w.push('data=?'); a.push(data); }
      if (antes) { w.push('id<?'); a.push(antes); }
      const r = (await env.DB.prepare(`SELECT id,em,por_id,por_nome,alvo_id,data,acao,resumo FROM auditoria ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ${lim + 1}`).bind(...a).all()).results;
      return J({ itens: r.slice(0, lim).map((x) => ({ ...x, resumo: String(x.resumo || '').replace(/;? ?despesas R\$[^;|]*/g, '').replace(/→/g, ' para ') })), mais: r.length > lim });
    }

    // POST /api/recalcular  (gestor): refaz bônus e ganho de todos os dias com as regras atuais
    // Mês a mês, em lotes; cada dia grava só se ninguém o alterou desde a leitura (senão vira `conflitos`, sem sobrescrever).
    if (seg[0] === 'recalcular' && seg.length === 1 && m === 'POST') {
      if (!souG) return erro(403, 'so_gestor');
      const [cfg, usR, fechR, mesR] = await Promise.all([cfgGeral(env), env.DB.prepare('SELECT id,nome,email FROM usuarios').all(),
        env.DB.prepare('SELECT mes FROM fechamentos').all(), env.DB.prepare('SELECT DISTINCT substr(data,1,7) m FROM dias ORDER BY m').all()]);
      const us = Object.fromEntries(usR.results.map((u) => [u.id, u]));
      const fechados = new Set(fechR.results.map((x) => x.mes));
      let alterados = 0, preservados = 0, conflitos = 0, invalidos = 0;
      for (const { m: mes } of mesR.results) {
        const rows = await lerDias(env, { de: mes + '-01', ate: mes + '-31' }), itens = [];
        for (const r of rows) {
          const a = r.dia;
          if (!Array.isArray(a.rotas) || !a.rotas.length) continue;
          let b;
          try { b = cleanDia(a, us[r.mot], { data: r.data, E: cfg.empresas, antigo: a, restringe: false }); }
          catch (e) { if (e instanceof ValorInvalido) { invalidos++; continue; } throw e; } // dado antigo fora dos tetos: não é recalculado
          if (Math.abs(b.gan - (+a.gan || 0)) > 0.004 || estavel(b.bonE) !== estavel(a.bonE)) {
            if (fechados.has(mes)) { preservados++; continue; } // mês fechado não muda em lote
            itens.push({ id: r.mot, data: r.data, dia: b, v: r.atualizado,
              aud: audCmd(env, eu, { acao: 'recalcular', alvo: r.mot, data: r.data, resumo: `Recalculou o bônus: ganho de ${brl(a.gan)} para ${brl(b.gan)}`, antes: semDesp(a), depois: b }) });
          }
        }
        const R = await gravarGuardado(env, itens);
        alterados += R.gravados.length; conflitos += R.conflitos.length;
      }
      return J({ ok: true, alterados, preservados, conflitos, invalidos });
    }

    // /api/backup (gestor)
    if (seg[0] === 'backup' && seg.length === 1) {
      if (!souG) return erro(403, 'so_gestor');
      if (m === 'GET') {
        const us = await usuariosOut(env), dias = await lerDias(env);
        const email = Object.fromEntries(us.map((u) => [u.id, u.email]));
        const pags = await lerPagamentos(env), pe = await lerPagEmp(env);
        return J({ v: 3, em: new Date().toISOString(), config: await cfgGeral(env), usuarios: us,
          dias: dias.map((d) => ({ email: email[d.mot], data: d.data, dia: d.dia })),
          pagamentos: pags.filter((p) => email[p.mot]).map((p) => ({ email: email[p.mot], mes: p.mes, q: p.q, valor: p.valor, em: p.em, por: email[p.por] || null })),
          pagEmp: pe.filter((p) => email[p.mot]).map((p) => ({ email: email[p.mot], emp: p.emp, ini: p.ini, fim: p.fim, valor: p.valor, bruto: p.bruto, em: p.em, por: email[p.por] || null })) });
      }
      if (m === 'POST') {
        const b = await corpo(request, MAXBACKUP);
        // modo "v2": importa dias de um backup antigo (app de usuário único) para um motorista escolhido
        if (b.modo === 'v2') {
          const dono = await env.DB.prepare('SELECT * FROM usuarios WHERE id=? AND motorista=1').bind(String(b.motorista || '')).first();
          if (!dono) return erro(400, 'motorista_inexistente');
          const E = b.e && typeof b.e === 'object' ? b.e : {};
          let cfgAtual = await cfgGeral(env), emp = 0;
          if (b.m && Array.isArray(b.m.empresas) && b.m.empresas.length && !cfgAtual.empresas.length) {
            cfgAtual = cleanConfig({ empresas: b.m.empresas });
            await lote(env, [...cmdsConfig(env, cfgAtual), cmdCfgVersao(env, novaVersao())]);
            emp = cfgAtual.empresas.length;
          }
          const d0 = cfgAtual.empresas[0] || { id: 'padrao', nome: 'Padrão' };
          const lista = [], invalidosV2 = [];
          for (const [data, v] of Object.entries(E)) {
            if (!dataReal(data) || !v || typeof v !== 'object') continue;
            const lv = legado(v, d0.id, d0.nome);
            // mesma regra da gravação ao vivo: horário só de 00:00 a 23:59 ("99:99" não vira dia gravado)
            if (horarioRuim(lv.rotas, lv)) { if (invalidosV2.length < 20) invalidosV2.push({ data, erro: 'horario_invalido', msg: 'horário inválido (use 00:00 a 23:59)' }); continue; }
            const dia = cleanDiaBackup(lv, dono);
            if (dia.rotas.length) lista.push({ id: dono.id, data, dia });
          }
          const R = await restaurarDias(env, eu, lista);
          await lote(env, [audCmd(env, eu, { acao: 'backup', alvo: dono.id, resumo: `Importou ${R.dias} dia(s) de um backup antigo para ${dono.nome}${R.dias_fechados ? ` (${R.dias_fechados} em mês fechado, ignorados)` : ''}` })]);
          return J({ ok: true, empresas: emp, ...R, invalidos: invalidosV2 });
        }
        // modo v3: restaura dias por e-mail (usuários já devem existir). Os dias passam pelo mesmo cálculo da gravação ao vivo (cleanDia).
        // Empresas do arquivo são ADICIONADAS/ATUALIZADAS; as que não estão no arquivo (e os vínculos usuário-empresa) não são tocadas.
        if (b.v === 3) {
          const atualCfg = await cfgGeral(env);
          let cfgFinal = atualCfg;
          if (b.config && Array.isArray(b.config.empresas) && b.config.empresas.length) {
            const novo = cleanConfig(b.config, atualCfg), ids = new Set(novo.empresas.map((e) => e.id));
            cfgFinal = { empresas: [...atualCfg.empresas.map((e) => (ids.has(e.id) ? novo.empresas.find((x) => x.id === e.id) : e)),
              ...novo.empresas.filter((e) => !atualCfg.empresas.some((a) => a.id === e.id))] };
          }
          const us = (await env.DB.prepare('SELECT * FROM usuarios WHERE motorista=1').all()).results;
          const porEmail = Object.fromEntries(us.map((u) => [u.email, u]));
          const mapa = new Map(), invalidos = []; let ign = 0;
          for (const d of Array.isArray(b.dias) ? b.dias : []) {
            const dono = d && porEmail[String(d.email || '').toLowerCase()];
            if (!dono || !dataReal(d.data) || !d.dia || typeof d.dia !== 'object') { ign++; continue; }
            if (horarioRuim(d.dia.rotas)) { ign++; if (invalidos.length < 20) invalidos.push({ email: dono.email, data: d.data, erro: 'horario_invalido', msg: 'horário inválido (use 00:00 a 23:59)' }); continue; }
            // bônus de empresas que não existem mais seguem como estavam no arquivo (o cálculo os mantém)
            const pre = { bonL: (Array.isArray(d.dia.bonL) ? d.dia.bonL : []).filter((x) => x && typeof x === 'object').map((x) => ({ m: dono.id, e: idc(x.e), v: n(x.v) })) };
            let dia;
            try { dia = cleanDia(d.dia, dono, { data: d.data, E: cfgFinal.empresas, antigo: pre, restringe: false }); }
            catch (e) { if (e instanceof ValorInvalido) { ign++; if (invalidos.length < 20) invalidos.push({ email: dono.email, data: d.data, msg: e.extra.msg }); continue; } throw e; }
            if (!dia.rotas.length) { ign++; continue; }
            if (dia.hr > 24) { ign++; if (invalidos.length < 20) invalidos.push({ email: dono.email, data: d.data, msg: 'jornada acima de 24 horas' }); continue; }
            mapa.set(dono.id + '|' + d.data, { id: dono.id, data: d.data, dia });
          }
          const R = await restaurarDias(env, eu, [...mapa.values()]);
          // pagamentos: upsert (o que não está no arquivo não é apagado); linha inválida é ignorada e contada
          const todosUs = (await env.DB.prepare('SELECT id,email FROM usuarios').all()).results, idPorEmail = Object.fromEntries(todosUs.map((u) => [u.email, u.id]));
          const pagMapa = new Map(); let pagIgn = 0;
          const emDe = (x) => (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(String(x || '')) ? String(x) : new Date().toISOString()).replace('T', ' ').slice(0, 19);
          for (const p of (Array.isArray(b.pagamentos) ? b.pagamentos : []).slice(0, 5000)) {
            const dono = p && porEmail[String(p.email || '').toLowerCase()], mes = String((p && p.mes) || ''), vp = p ? (() => { try { return valorPago(p.valor); } catch { return { e: 1 }; } })() : { e: 1 };
            if (!dono || !MES_OK.test(mes) || (p.q !== 1 && p.q !== 2) || vp.e) { pagIgn++; continue; }
            const emOk = emDe(p.em);
            pagMapa.set(dono.id + '|' + mes + '|' + p.q, { mot: dono.id, mes, q: p.q, valor: vp.v, em: emOk, por: idPorEmail[String(p.por || '').toLowerCase()] || eu.id });
          }
          const pagLinhas = [...pagMapa.values()], peMapa = new Map();
          for (const p of (Array.isArray(b.pagEmp) ? b.pagEmp : []).slice(0, 5000)) {
            const dono = p && porEmail[String(p.email || '').toLowerCase()], vp = p ? (() => { try { return valorPago(p.valor); } catch { return { e: 1 }; } })() : { e: 1 };
            if (!dono || vp.e || !dataReal(p.ini) || !dataReal(p.fim) || p.fim < p.ini) { pagIgn++; continue; }
            const emp = idc(p.emp) || ''; peMapa.set([dono.id, emp, p.ini, p.fim].join('|'), { mot: dono.id, emp, ini: p.ini, fim: p.fim, valor: vp.v, bruto: brutoPago(p.bruto).e ? null : brutoPago(p.bruto).v, em: emDe(p.em), por: idPorEmail[String(p.por || '').toLowerCase()] || eu.id });
          }
          const cfgMudou = estavel(cfgFinal) !== estavel(atualCfg); // só quando o arquivo mudou mesmo alguma empresa (restaurar o mesmo backup não mexe na config nem na versão dela)
          await lote(env, [...cmdsPagamentos(env, pagLinhas), ...cmdsPagEmp(env, [...peMapa.values()]), ...(cfgMudou ? [...cmdsConfig(env, cfgFinal), cmdCfgVersao(env, novaVersao())] : []),
            audCmd(env, eu, { acao: 'backup', resumo: `Restaurou ${R.dias} dia(s) de um backup${R.dias_fechados ? `; ${R.dias_fechados} em mês fechado, ignorados` : ''}${R.conflitos.length ? `; ${R.conflitos.length} alterados durante a restauração, mantidos` : ''}` })]);
          return J({ ok: true, ignorados: ign, invalidos, ...R, pagamentos: { restaurados: pagLinhas.length + peMapa.size, ignorados: pagIgn } });
        }
        return erro(400, 'backup_invalido');
      }
    }

    return erro(404, 'rota_inexistente');
  } catch (e) {
    if (e && e.http) return erro(e.http, e.message, e.extra || {});
    // gatilho de limites do banco (esquema v4) recusou um valor negativo/absurdo que passou pela API: é entrada inválida, não falha nossa
    if (/(valor negativo|valor fora do limite)/.test(String(e && e.message))) return erro(400, 'valor_implausivel', { msg: 'Valor fora do permitido.' });
    const id = 'e' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    console.error(JSON.stringify({ nivel: 'erro', id, metodo: request.method, rota: new URL(request.url).pathname, msg: e && e.message, pilha: e && e.stack }));
    return erro(500, 'erro_interno', { id });
  }
}
