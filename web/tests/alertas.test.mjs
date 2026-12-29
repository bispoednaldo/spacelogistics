// Alertas do gestor e do motorista, resumo do dia, textos da IA e tarefa das 6h
import assert from 'node:assert/strict';
import ALERTAS from '../public/lib/alertas.js';
import { handle, _limpaLimite } from '../server/api.js';
import { agenda, avisoFechamento } from '../server/agenda.js';
import { textoOk, lerResposta, maestro, problemas } from '../server/ia.js';
import { novoD1, comVersao } from './d1shim.mjs';
import { criarEmissor } from './jwt.mjs';
let ok = 0; const T = async (n, f) => { _limpaLimite(); await f(); ok++; console.log('✓', n); };
const k = (d) => new Date(Date.UTC(2026, 11, d, 12)).toISOString().slice(0, 10); // k(1) = 01/12/2026; negativos caem em novembro
const dia = (ent, fal, o = {}) => ({ ent, fal, hr: 8, gan: ent * 5, rotas: [{ emp: 'ea', en: 'A', nome: 'Rota A', ent, fal, un: 5 }], ...o });
const U = [{ id: 'z', nome: 'Zeddie', motorista: true, ativo: true }], E = [{ id: 'ea', nome: 'A', metaSuc: 0, metaGanho: 0 }], H = '2026-12-17';
const mk = (L, mot = 'z') => L.map(([d, e, f, o]) => ({ mot, data: k(d), dia: dia(e, f, o) }));
const base = mk([[1, 97, 3], [2, 97, 3], [3, 97, 3], [4, 97, 3], [7, 97, 3], [8, 97, 3]]);
const queda = [...base, ...mk([[10, 90, 3, { rotas: [{ emp: 'ea', en: 'A', nome: 'Centro', ent: 90, fal: 3, un: 5 }] }], [11, 90, 3], [14, 80, 20], [16, 95, 4]])];
const G = (dias, o = {}) => ALERTAS.gestor({ dias, usuarios: U, empresas: E, resp: [], hoje: H, ...o });
await T('gestor: queda da taxa com contexto e dia certo', () => {
  const a = G(queda).find((x) => x.tipo === 'taxa_queda'); assert.ok(a); assert.match(a.fato, /Zeddie: 92,21% nos últimos 4 dias trabalhados\. Nos 6 anteriores, 97,00%/);
  assert.deepEqual(a.ctx, ['Começou a rota Centro em 10/12.', '66,67% dos insucessos vieram do dia 14/12.']); assert.equal(a.ir.data, '2026-12-14');
  assert.deepEqual(G(base), [], 'poucos dias: sem alerta'); assert.equal(G(queda, { usuarios: [{ ...U[0], ativo: false }] }).length, 0);
});
await T('respostas: resolvido não repete, inútil silencia, três inúteis desligam o tipo; motivo vira contexto', () => {
  const a = G(queda).find((x) => x.tipo === 'taxa_queda'), R = (o) => [{ tipo: 'taxa_queda', alvo: 'z', chave: 'x', resp: 'resolvido', motivo: '', em: '2026-12-10 10:00:00', ...o }], tem = (r) => G(queda, { resp: r }).some((x) => x.tipo === 'taxa_queda');
  assert.equal(tem(R({ chave: a.chave, em: '2026-01-01' })), false); assert.equal(tem(R()), false); assert.equal(tem(R({ em: '2026-11-20' })), true); assert.equal(tem(R({ em: '2026-11-20', resp: 'inutil' })), false);
  assert.equal(tem(R({ alvo: 'w' })), true); assert.equal(tem(['a', 'b', 'c'].flatMap((x) => R({ alvo: x, chave: x, resp: 'inutil' }))), false);
  const c = G(queda, { resp: R({ tipo: 'volume', motivo: 'veiculo' }) }).find((x) => x.tipo === 'taxa_queda'); assert.ok(c.ctx.includes('Em 10/12 você marcou: troca de veículo.'));
});
await T('gestor: volume, jornada, meta de taxa, ganho por pacote e projeção', () => {
  const v = [...mk([[-12, 100, 1], [-10, 100, 1], [-8, 100, 1], [-6, 100, 1], [-5, 100, 1], [-3, 100, 1], [-1, 100, 1], [1, 100, 1], [2, 100, 1], [3, 100, 1], [4, 100, 1], [5, 100, 1]]), ...mk([[12, 60, 1, { hr: 12 }], [14, 60, 1, { hr: 11.5 }], [16, 60, 1]])], t = G(v, { empresas: [{ ...E[0], metaSuc: 99.5, metaGanho: 90000 }] }).map((x) => x.tipo);
  for (const x of ['volume', 'jornada', 'taxa_meta', 'projecao_meta']) assert.ok(t.includes(x), x + ' em ' + t);
  assert.ok(G([...base, ...mk([[10, 97, 3, { gan: 200 }], [11, 97, 3, { gan: 200 }], [14, 97, 3, { gan: 200 }], [16, 97, 3, { gan: 200 }]])]).some((x) => x.tipo === 'ganho_pacote'));
});
// rodou mais dias, com menos pacotes em cada um: a semana foi melhor, não pior
const REAL = mk([[-10, 100, 4], [-1, 120, 5], [5, 97, 10], [6, 129, 6], [12, 67, 1], [13, 192, 7], [19, 174, 7], [20, 126, 1], [24, 77, 0], [27, 78, 0], [28, 91, 6]]);
const DS = (dias, o = {}) => ALERTAS.desempenho({ dias, usuarios: U, empresas: E, hoje: '2026-12-29', ...o });
await T('desempenho: dias, pacotes, insucessos e taxa juntos, contra a média por semana', () => {
  const d = DS(REAL)[0]; assert.deepEqual(d.itens.map((i) => [i.v, i.antes, i.tom]), [['3', '1,8', ''], ['246', '226', ''], ['6', '9,3', 'bom'], ['97,62%', '96,07%', 'bom']]);
  assert.equal(d.rotulo, 'Melhor que o habitual'); assert.deepEqual(d.sentidos, { dias: 'sobe', pacotes: 'igual', carga: 'cai', insucessos: 'cai', taxa: 'sobe' }); assert.equal(d.periodo, 'Últimos 7 dias, até 28/12'); assert.match(d.ctx.join(' '), /^Rodou mais dias, .*Todos os insucessos vieram do dia 28\/12\.$/);
  assert.equal(ALERTAS.gestor({ dias: REAL, usuarios: U, empresas: E, resp: [], hoje: '2026-12-29' }).some((a) => a.tipo === 'volume'), false, 'menos por dia, mais na semana: não é queda');
  // o dia de hoje só conta depois de lançado
  assert.equal(DS([...REAL, ...mk([[29, 50, 0]])])[0].periodo, 'Últimos 7 dias, até 29/12');
  // cada nível
  const B = []; for (let i = -5; i <= 21; i += 2) B.push([i, 100, 2]); const n = (L, o) => DS(mk([...B, ...L]), o)[0];
  assert.equal(n([[23, 100, 2], [25, 100, 2], [27, 100, 2], [28, 60, 1]]).nivel, 'igual'); let x = n([[23, 100, 12], [25, 100, 2], [27, 100, 2], [28, 50, 1]]); assert.equal(x.nivel, 'ruim'); assert.equal(x.sentidos.taxa, 'cai'); assert.equal(x.sug, 'Veja com o motorista o que houve no dia 23/12.');
  x = n([[27, 100, 2]]); assert.equal(x.nivel, 'menos', 'rodar menos dias, com a mesma taxa e a mesma carga, não é desempenho ruim'); assert.equal(x.itens[1].tom, ''); assert.equal(x.ctx[0], 'Rodou menos dias e entregou menos pacotes.'); assert.equal(x.sug, 'Confirme se ele volta aos dias de costume.'); assert.equal(n([[23, 150, 0], [25, 150, 0], [27, 150, 0], [28, 150, 0]]).nivel, 'bom');
  assert.equal(n([[23, 150, 15], [25, 150, 15], [27, 150, 15], [28, 150, 15]]).nivel, 'misto'); x = n([]); assert.equal(x.nivel, 'parado'); assert.equal(x.ia, false); assert.equal(x.itens[3].v, 'Sem dados');
  assert.match(n([[23, 100, 2], [25, 100, 2], [27, 100, 2], [28, 60, 1]], { empresas: [{ ...E[0], metaSuc: 99 }] }).ctx.join(' '), /abaixo da meta da empresa, de 99,00%/);
  // folga de um dia não rebaixa; férias não inflam a semana seguinte; amostra pequena não julga a taxa; menos carga por dia é queda
  const cinco = (a, b, e = 100, f = 2) => { const L = []; for (let i = a; i <= b; i++) if (new Date(k(i) + 'T12:00Z').getUTCDay() % 6) L.push([i, e, f]); return L; }, H2 = { hoje: '2026-12-28' };
  x = DS(mk(cinco(-10, 27).filter((d) => d[0] !== 25)), H2)[0]; assert.equal(x.nivel, 'menos'); assert.equal(x.itens[0].v, '4'); assert.equal(x.ctx[0], 'Rodou menos dias e entregou menos pacotes.');
  x = DS(mk([...cinco(-7, 5), ...cinco(21, 27)]), H2)[0]; assert.deepEqual([x.itens[0].antes, x.itens[1].antes, x.nivel], ['5', '500', 'igual'], 'férias no meio');
  x = n([[27, 10, 1]]); assert.equal(x.sentidos.taxa, 'igual'); assert.match(x.ctx.join(' '), /poucos pacotes para julgar/); x = n([[23, 60, 1], [25, 60, 1], [27, 60, 1], [28, 60, 1]]); assert.equal(x.nivel, 'ruim'); assert.equal(x.sug, 'Pergunte à empresa se a carga diminuiu.');
  // resumo: cada motorista contra a própria média
  const dois = []; for (let i = 1; i <= 27; i++) { dois.push(...mk([[i, 200, 4]], 'z')); if (i > 23) dois.push(...mk([[i, 50, 1]], 'b')); } const rr = ALERTAS.resumo({ dias: dois, usuarios: [...U, { id: 'b', nome: 'Bia', motorista: true, ativo: true }], hoje: '2026-12-28' }); assert.deepEqual(rr.obs, ['Comparado com a média, o dia teve volume parecido e taxa de sucesso parecida.']);
  // sem histórico não compara; motorista novo: a média usa as semanas que ele tem; inativo e quem só é gestor ficam fora
  x = DS(mk([[27, 50, 1], [28, 50, 1]]))[0]; assert.equal(x.nivel, 'novo'); assert.equal(x.itens[1].antes, ''); assert.equal(DS(mk([[8, 70, 0], [12, 70, 0], [16, 70, 0], [28, 70, 0]]))[0].itens[1].antes, '105');
  assert.equal(DS(REAL, { usuarios: [{ ...U[0], ativo: false }] }).length, 0); assert.equal(DS([]).length, 0);
  // quem precisa de atenção vem primeiro
  assert.deepEqual(DS([...REAL, ...mk([...B, [27, 100, 20]], 'b')], { usuarios: [...U, { id: 'b', nome: 'Bia', motorista: true, ativo: true }] }).map((d) => d.nome), ['Bia', 'Zeddie']);
});
await T('IA do desempenho: recusa texto que inverte o que o sistema disse e média tratada como total', () => {
  const d = DS(REAL)[0], D = JSON.stringify({ ja_visto: d.titulo + '. ' + d.fato, observacoes: d.ctx, sentidos: d.sentidos }), P = (contexto) => problemas({ contexto, sugestao: d.sug }, D, 'desempenho');
  for (const c of ['Rodou mais dias e a taxa melhorou. Pode ser que a carga menor tenha ajudado.', 'Pegou mais dias, com carga menor em cada um, e caprichou.', 'O volume ficou parecido e os insucessos ficaram no dia 28/12.', 'Rodou mais dias, levando menos pacotes em cada um.', 'A taxa não caiu, tá indo bem.', 'Os insucessos diminuíram e a taxa subiu.']) assert.deepEqual(P(c), [], c);
  for (const c of ['O volume caiu bastante nessa semana.', 'A taxa caiu, pode ser a região.', 'Rodou menos dias que o normal.', 'A carga aumentou em cada dia.', 'Os insucessos aumentaram nessa semana.', 'A taxa, que vinha boa, caiu.']) assert.match(P(c).join(), /o texto diz outra coisa/, c); assert.match(problemas({ contexto: 'Fez uma boa semana, viu?', sugestao: 'Pergunta por que a taxa caiu.' }, D, 'desempenho').join(), /sugestao: a taxa de sucesso subiu/); assert.deepEqual(problemas({ contexto: 'Fez uma boa semana, viu?', sugestao: 'Pergunta se ele topa menos dias na próxima.' }, D, 'desempenho'), []); assert.match(P('Foram 246 pacotes, pode ser a época.').join(), /repete o que já está na tela/);
  const M = JSON.stringify({ observacoes: ['A média foi de 129 para 82 pacotes por dia trabalhado.'] }); assert.match(problemas({ contexto: 'O volume caiu pra 82 pacotes nos últimos dias.', sugestao: d.sug }, M).join(), /média por dia trabalhado/); assert.doesNotMatch(problemas({ contexto: 'Caiu pra 82 pacotes por dia, talvez pela época.', sugestao: 'Vê com a empresa se mudou algo.' }, M).join(), /média/);
});
await T('resumo: dia, destaque, quem não lançou, semana na segunda, quinzena no dia 16; aviso sem dinheiro', () => {
  const S = (dias, hoje) => ALERTAS.resumo({ dias, usuarios: U, hoje }); let r = S(queda, '2026-12-17');
  assert.equal(r.titulo, 'Resumo de 16/12'); assert.equal(r.dia, '1 motorista · 95 pacotes · 4 insucessos · 95,96% de sucesso'); assert.equal(S([], '2026-12-17').vazio, true);
  r = S(mk([[1, 50, 1], [2, 50, 1], [3, 50, 1], [4, 50, 1], [5, 50, 1], [7, 80, 1]]), '2026-12-08'); assert.deepEqual(r.linhas.map((l) => l.t), ['Média das 4 semanas anteriores', 'Destaque']); assert.doesNotMatch(ALERTAS.aviso(r, 0, 0).texto, /4 semanas/, 'a notificação continua curta'); assert.deepEqual(r.obs, ['Comparado com a média, o dia teve mais pacotes e taxa de sucesso parecida.']);
  r = S(queda, '2026-12-14'); assert.ok(r.linhas.some((l) => l.t === 'Semana' && /374 pacotes/.test(l.x)), JSON.stringify(r.linhas));
  r = S(queda, '2026-12-16'); assert.ok(r.linhas.some((l) => l.t === 'Quinzena encerrada' && /R\$/.test(l.x))); const a = ALERTAS.aviso(r, 1, 2); assert.doesNotMatch(a.texto, /R\$/); assert.match(a.texto, /veja o fechamento\. 1 alerta e 2 pendências para ver\.$/);
  const h = []; for (let d = -20; d <= 14; d++) if (new Date(k(d) + 'T12:00Z').getUTCDay() % 6) h.push([d, 50, 1]); assert.ok(S(mk(h), '2026-12-16').linhas.some((l) => l.t === 'Sem lançamento' && l.x === 'Zeddie.'));
});
await T('motorista: recorde, meta sem pressão, meta batida, despesas só com dados do aparelho, dias longos', () => {
  const M = (dias, o = {}) => ALERTAS.motorista({ dias, resp: [], hoje: H, ...o }), rec = [...base, ...mk([[16, 130, 2]])];
  assert.equal(M(rec)[0].tipo, 'recorde'); assert.match(M(rec)[0].fato, /130 pacotes entregues em 16\/12\. O recorde anterior era 97/);
  let m = M(rec, { meta: 20000 }).find((a) => a.tipo === 'meta'); assert.match(m.sug, /ajuste a meta em vez de esticar a jornada/); assert.match(M(rec, { meta: 4500 }).find((a) => a.tipo === 'meta').sug, /No seu ritmo/); assert.equal(M(rec, { meta: 1000 })[0].tipo, 'meta_batida');
  const D = [[-12, 60], [-6, 60], [3, 60], [14, 90], [16, 60]].map(([d, val]) => ({ data: k(d), cat: 'Combustível', val })); assert.equal(M(rec).some((a) => a.tipo === 'despesas'), false);
  m = M(rec, { desp: D }).find((a) => a.tipo === 'despesas'); assert.ok(m && m.local); assert.match(m.sug, /Combustível: R\$ 150,00/);
  assert.equal(M(mk([[14, 50, 1, { hr: 12 }], [16, 50, 1, { hr: 12 }]]))[0].tipo, 'jornada');
});
await T('IA: só aceita números dos dados, tamanho e vocabulário', () => {
  const d = '{"fato":"93,1% em 4 dias, 12/12"}'; assert.equal(textoOk('Queda para 93,1% em 4 dias.', d), true); assert.equal(textoOk('Queda de 5 pontos.', d), false); assert.equal(textoOk('A culpa é do motorista.', d), false); assert.equal(textoOk('x'.repeat(300), d), false); assert.equal(textoOk(null, d), false);
  assert.deepEqual(lerResposta({ choices: [{ message: { content: '```json\n{"contexto":"a","sugestao":"b"}\n```' } }] }), { contexto: 'a', sugestao: 'b' }); assert.equal(lerResposta({ response: 'oi' }), null);
  assert.deepEqual(ALERTAS.texto({ chave: 'c', marca: '1', ctx: ['A.', 'B.'], sug: 's' }, [{ chave: 'c', marca: '2', contexto: 'ia', sugestao: 'ia' }]), { contexto: 'A. B.', sugestao: 's', ia: false });
});

await T('Maestro: aprova, corrige, insiste uma vez, reprova; o que sobra com erro não sai', async () => {
  const D = JSON.stringify({ fato: '92,2% em 4 dias. Antes, 97,0%.', observacoes: ['67% vieram do dia 14/12.'] }), bom = { contexto: 'Pode ter relação com o dia 14/12.', sugestao: 'Confira o dia 14/12.' }, ruim = { contexto: 'Caiu 4,8 pontos em 14/12.', sugestao: bom.sugestao };
  const roda = async (R, t, p = 'gestor') => { const v = []; const r = await maestro({ AI: { run: async (m, o) => { v.push(JSON.parse(o.messages[1].content)); const x = R[v.length - 1]; if (!x) throw new Error('fora'); return { response: x }; } } }, p, D, t); return { r, v }; };
  let x = await roda([{ veredito: 'aprovado', contexto: 'outra coisa qualquer', sugestao: 'outra coisa' }], bom); assert.deepEqual(x.r, bom, 'aprovado: texto do autor');
  x = await roda([{ veredito: 'corrigido', ...bom }], ruim); assert.deepEqual(x.r, bom); assert.match(x.v[0].problemas[0], /número que não está nos dados: 4,8/);
  x = await roda([{ veredito: 'corrigido', erro: 'numero', motivo: 'data trocada', ...bom }, { veredito: 'corrigido', erro: 'numero', contexto: 'Falta confirmar o dia 14/12.', sugestao: bom.sugestao }], bom); assert.equal(x.r.contexto, 'Falta confirmar o dia 14/12.'); assert.match(x.v[1].problemas[0], /não corrigiu: data trocada/);
  assert.equal((await roda([{ veredito: 'aprovado', ...ruim }, { veredito: 'aprovado', ...ruim }], ruim)).r, null, 'aprovar com número inventado não vale'); assert.equal((await roda([{ veredito: 'reprovado', ...bom }], bom)).r, null); assert.equal((await roda([], bom)).r, null, 'sem Maestro não sai');
  assert.match(problemas({ contexto: 'A queda de 92,2% pode ter relação com a rota.', sugestao: bom.sugestao }, D)[0], /não o tamanho da mudança/); assert.deepEqual(problemas({ contexto: 'A queda para 92,2% pode ter relação com a rota.', sugestao: bom.sugestao }, D), []);
  assert.match(problemas({ contexto: 'A rota causou a queda.', sugestao: bom.sugestao }, D)[0], /causa dada como certa/); assert.equal(problemas({ contexto: 'Você foi melhor que todos.', sugestao: 'Acelere amanhã.' }, D, 'motorista').length, 2);
  // estilo: quem cobra é o código; mexida só de gosto não vale, e "pode ser" já é hipótese
  for (const c of ['Olhar para o horizonte e não ver o caminho é o primeiro erro.', 'O motor que trabalha demais perde o brilho.', 'A queda na performance coincide com a rota.', 'O volume não sustenta o objetivo.']) assert.match(problemas({ contexto: c, sugestao: bom.sugestao }, D).join(), /frase feita/, c);
  assert.deepEqual(problemas({ contexto: 'O motorista mudou de rota. Pode ser isso, tá?', sugestao: bom.sugestao }, D), []);
  x = await roda([{ veredito: 'corrigido', erro: 'nenhum', contexto: 'Verificou-se possível relação com 14/12.', sugestao: bom.sugestao }], bom); assert.deepEqual(x.r, bom);
  const hip = { contexto: 'Pode ser a rota nova.', sugestao: bom.sugestao }; assert.deepEqual((await roda([{ veredito: 'corrigido', erro: 'causa', contexto: 'A rota mudou.', sugestao: bom.sugestao }], hip)).r, hip);
  assert.match(problemas({ contexto: 'Caiu pra 92,2%.', sugestao: bom.sugestao }, JSON.stringify({ ja_visto: '92,2% em 4 dias.', observacoes: ['14/12'] })).join(), /repete o que já está na tela/);
});

const TEAM = 'equipe.cloudflareaccess.com', em = criarEmissor(TEAM, 'aud'); const _d = Date.now, t0 = _d(); Date.now = () => Date.UTC(2026, 11, 17, 9) + (_d() - t0);
let push = []; globalThis.fetch = async (u) => { u = String(u); if (u.includes('/certs')) return Response.json(em.jwks); push.push(u); return new Response('', { status: 201 }); };
const DB = novoD1(new URL('../schema.sql', import.meta.url).pathname), env = { DB, TEAM_DOMAIN: TEAM, POLICY_AUD: 'aud', GESTOR_INICIAL: 'g@x.com', PERMITIR_DATA_FUTURA: '1' };
const call = async (e, m, p, b, ctx) => { const r = await handle(new Request('https://a.com' + comVersao(DB, m, p), { method: m, headers: { 'x-app': '1', 'content-type': 'application/json', 'cf-access-jwt-assertion': em.emitir(e) }, body: b ? JSON.stringify(b) : undefined }), env, ctx); return { s: r.status, j: await r.json() }; };
const g = (...a) => call('g@x.com', ...a), q1 = (s, ...a) => DB._db.prepare(s).get(...a);
await T('API: responder, motivo, desfazer; só gestor; motorista não recebe respostas', async () => {
  await g('GET', '/api/boot'); await g('PUT', '/api/config', { empresas: [{ id: 'ea', nome: 'A', un: 5 }] });
  const id = (await g('POST', '/api/usuarios', { email: 'z@x.com', nome: 'Zeddie', motorista: true, emps: ['ea'] })).j.id;
  for (const r of queda) { const x = await g('PUT', `/api/dias/${id}/${r.data}`, { rotas: [{ emp: 'ea', un: 5, ent: r.dia.ent, fal: r.dia.fal, ini: '08:00', fim: '16:00' }] }); assert.equal(x.s, 200, JSON.stringify(x.j)); }
  const P = (b, e = 'g@x.com') => call(e, 'PUT', '/api/alertas', { chave: 'volume|' + id, tipo: 'volume', alvo: id, resp: 'resolvido', ...b });
  assert.equal((await P({}, 'z@x.com')).j.erro, 'so_gestor'); assert.equal((await P({ resp: 'x' })).s, 400); assert.equal((await P({ tipo: 'taxa_queda' })).s, 400); assert.equal((await P({ motivo: 'gripe' })).j.erro, 'motivo_invalido');
  assert.equal((await P({ motivo: 'veiculo' })).j.respostas[0].motivo, 'veiculo'); assert.equal((await g('GET', '/api/boot')).j.alertaRespostas.length, 1); assert.equal((await call('z@x.com', 'GET', '/api/boot')).j.alertaRespostas, undefined);
  assert.equal((await P({ resp: '' })).j.respostas.length, 0);
});
await T('IA no boot: escreve depois da resposta, sem nome do motorista, uma vez; resposta ruim vira texto padrão', async () => {
  const pedidos = [], sistemas = []; let saida = '{"veredito":"aprovado","contexto":"A queda pode ter relação com o dia 14/12.","sugestao":"Confira os insucessos do dia 14/12."}';
  env.AI = { run: async (m, o) => { pedidos.push(o.messages[1].content); sistemas.push(o.messages[0].content); return { choices: [{ message: { content: saida } }] }; } };
  const boot = async () => { const f = []; const r = await call('g@x.com', 'GET', '/api/boot', null, { waitUntil: (p) => f.push(p) }); await Promise.all(f); return r.j; };
  await boot(); assert.ok(pedidos.length >= 2); assert.ok(pedidos.every((p) => !p.includes('Zeddie')), pedidos.join()); assert.ok(pedidos.some((p) => p.includes('destinatario')), 'passou pelo Maestro'); const n = pedidos.length;
  const j = await boot(); assert.equal(pedidos.length, n, 'não repete'); const a = ALERTAS.gestor({ dias: j.dias, usuarios: j.usuarios, empresas: j.config.empresas, resp: j.alertaRespostas, hoje: j.hoje }).find((x) => x.tipo === 'taxa_queda'); assert.equal(ALERTAS.texto(a, j.alertaTextos).ia, true); assert.equal(ALERTAS.texto(a, j.alertaTextos).contexto, 'A queda pode ter relação com o dia 14/12.');
  assert.ok(!sistemas.some((x) => /All Might|Genkai|Urahara|Shiroe|Netero|Reigen|Makarov|Hiruzen/.test(x)), 'nenhum personagem no pedido');
  DB._db.exec("UPDATE alerta_textos SET em='2026-12-01 00:00:00'"); assert.equal((await boot()).alertaTextos.length, 0, 'estilo antigo não aparece'); assert.ok(pedidos.length > n, 'e é escrito de novo');
  DB._db.exec('DELETE FROM alerta_textos'); saida = '{"veredito":"aprovado","contexto":"Caiu 77 pontos.","sugestao":"x"}'; await boot(); const t = ALERTAS.texto(a, (await boot()).alertaTextos); assert.match(t.contexto, /66,67% dos insucessos/); assert.equal(t.sugestao, a.sug);
  DB._db.exec("DELETE FROM alerta_textos; UPDATE meta SET valor='2026-12-17|60' WHERE chave='ia_uso'"); const m = pedidos.length; await boot(); assert.equal(pedidos.length, m, 'limite diário');
});
await T('dia sem lançamento: a IA não escreve sobre o resumo vazio', async () => {
  const ag = Date.now, f = [], ped = []; const t = ag(); Date.now = () => ag() + 864e5 * 2; // dois dias depois, ninguém lançou ontem
  DB._db.exec("DELETE FROM alerta_textos; DELETE FROM meta WHERE chave='ia_uso'"); env.AI = { run: async (m, o) => { ped.push(o.messages[1].content); return { choices: [{ message: { content: '{}' } }] }; } };
  const r = await call('g@x.com', 'GET', '/api/boot', null, { waitUntil: (p) => f.push(p) }); await Promise.all(f); Date.now = ag;
  assert.equal(r.s, 200); assert.ok(ped.every((p) => !/Resumo de|Nenhum dia lançado/.test(p)), ped.join('\n'));
});
await T('6h: um resumo por gestor, não repete no mesmo dia, IA fora do ar não impede', async () => {
  const u = DB._db.prepare("SELECT id FROM usuarios WHERE email='g@x.com'").get().id, par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  DB._db.prepare("INSERT INTO aparelhos (id,usuario_id,tipo,destino,p256dh,auth) VALUES ('a',?,'web','https://fcm.googleapis.com/x',?,?)").run(u, Buffer.from(await crypto.subtle.exportKey('raw', par.publicKey)).toString('base64url'), Buffer.alloc(16, 1).toString('base64url'));
  DB._db.exec("DELETE FROM meta WHERE chave='ia_uso'"); env.AI = { run: async () => { throw new Error('fora'); } }; push = [];
  const t = Date.UTC(2026, 11, 17, 9); let r = await agenda(env, t); assert.equal(r.gestores, 1); assert.equal(r.avisos, 1); assert.equal(push.length, 1);
  assert.deepEqual(await agenda(env, t), { repetida: true }); assert.equal(push.length, 1); r = await agenda(env, t + 864e5); assert.equal(r.avisos, 0, 'ninguém lançou o dia anterior: não envia nada'); assert.equal(r.gestores, 0); assert.equal(push.length, 1);
  // k(21) = segunda, sem lançamento no domingo: só o fechamento da semana; na segunda seguinte não houve semana e nada sai
  r = await agenda(env, Date.UTC(2026, 11, 21, 9)); assert.equal(r.avisos, 1); assert.equal(push.length, 2); r = await agenda(env, Date.UTC(2026, 11, 28, 9)); assert.equal(r.avisos, 0); assert.equal(push.length, 2);
  const S = (dias, hoje) => avisoFechamento(ALERTAS.resumo({ dias, usuarios: U, hoje }));
  let f = S(queda, '2026-12-21'); assert.equal(f.titulo, 'Fechamento da semana'); assert.match(f.texto, /^175 pacotes · /); assert.doesNotMatch(f.texto, /Nenhum dia|pendência/);
  f = S(base, '2026-12-16'); assert.equal(f.titulo, 'Fechamento da quinzena'); assert.equal(f.texto, 'Quinzena encerrada com 6 dias lançados. Veja o fechamento no app.'); assert.equal(S(base, '2026-12-17'), null);
  f = S(mk([[25, 50, 1], [27, 50, 1]], 'z').map((x) => ({ ...x, data: x.data.replace('2026-12', '2027-01') })), '2027-02-01'); assert.equal(f.titulo, 'Fechamento da semana e da quinzena'); assert.doesNotMatch(f.texto, /R\$/);
});
console.log(`\n${ok} testes de alertas OK`);
