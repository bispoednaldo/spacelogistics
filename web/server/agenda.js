// Tarefa das 6h (Brasília): resumo do dia anterior para cada gestor e, para o motorista, no máximo um elogio.
// Roda num Worker próprio (agenda/), porque o Pages não tem agendador.
import CALC from '../public/lib/calc.js';
import ALERTAS from '../public/lib/alertas.js';
import { avisar } from './avisos.js';
import { escrever, itensGestor } from './ia.js';
import { lerConfig, lerDias, lerPagamentos, lerPagEmp } from './repo.js';
const hojeBR = (t) => new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
const menos = (k, n) => new Date(Date.parse(k + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
export const lerRespostas = async (env, uid) => (await env.DB.prepare("SELECT tipo,alvo,chave,resp,motivo,em FROM alerta_respostas WHERE usuario_id=? AND em>=datetime('now','-60 day') ORDER BY em").bind(uid).all()).results;

// ninguém lançou o dia anterior, mas fechou a semana (segunda) ou a quinzena (dias 1 e 16): só o fechamento, sem valores (tela bloqueada)
export function avisoFechamento(resumo) {
  const L = (t) => resumo.linhas.find((l) => l.t === t), s = L('Semana'), q = L('Quinzena encerrada');
  if (!s && !q) return null;
  return { titulo: 'Fechamento ' + [s && 'da semana', q && 'da quinzena'].filter(Boolean).join(' e '), texto: [s && s.x, q && `Quinzena encerrada com ${q.x.split(' brutos em ')[1]} Veja o fechamento no app.`].filter(Boolean).join(' ') };
}
async function contarPendencias(env, dias, usuarios, hoje, empresas) {
  const [ped, conf, fech, pag, novos] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) c FROM pedidos_liberacao WHERE status='aberto'").first(),
    env.DB.prepare('SELECT usuario_id m,data,versao v FROM conferencias').all(), env.DB.prepare('SELECT mes FROM fechamentos').all(), lerPagamentos(env, { desde: menos(hoje, 100).slice(0, 7) }), lerPagEmp(env, { desde: menos(hoje, 100) }).catch(() => [])]); // este Worker não cria tabelas: logo depois de publicar, ela pode ainda não existir
  const ok = new Set(conf.results.map((c) => `${c.m}|${c.data}|${c.v}`)), F = new Set(fech.results.map((x) => x.mes)), ver = new Map(dias.map((d) => [d.mot + '|' + d.data, d.atualizado]));
  const nc = CALC.conferirDias(dias).filter((x) => !F.has(x.data.slice(0, 7)) && !ok.has(`${x.mot}|${x.data}|${ver.get(x.mot + '|' + x.data)}`)).length;
  const np = CALC.pagamentos(dias, CALC.juntaPagamentos(pag, novos), empresas, hoje).filter((g) => g.vence).length;
  const na = usuarios.filter((u) => u.motorista && u.ativo && (CALC.ausencia(dias.filter((r) => r.mot === u.id).map((r) => r.data), hoje) || {}).alerta).length;
  return ped.c + nc + np + na;
}
// agora: instante em ms. Repetir no mesmo dia não envia de novo
export async function agenda(env, agora = Date.now()) {
  const hoje = hojeBR(agora);
  const r = await env.DB.prepare("INSERT INTO meta (chave,valor) VALUES ('agenda',?1) ON CONFLICT(chave) DO UPDATE SET valor=?1 WHERE valor<>?1 RETURNING valor").bind(hoje).first();
  if (!r) return { repetida: true };
  const [U, cfg, dias] = await Promise.all([env.DB.prepare('SELECT id,nome,email,gestor,motorista,ativo FROM usuarios WHERE ativo=1').all(), lerConfig(env), lerDias(env, { de: menos(hoje, 90) })]);
  const usuarios = U.results.map((u) => ({ ...u, nome: u.nome || 'Motorista', gestor: !!u.gestor, motorista: !!u.motorista, ativo: true })), nomes = usuarios.map((u) => u.nome).filter((n) => n !== 'Motorista').sort((a, b) => b.length - a.length);
  const out = { gestores: 0, motoristas: 0, avisos: 0 };
  const ia = []; // os textos vêm depois de todos os avisos: uma IA lenta não atrasa nem corta o aviso de ninguém
  const lancou = dias.some((d) => d.data === menos(hoje, 1)); // ninguém lançou o dia anterior: nenhuma notificação, fora o fechamento da semana ou da quinzena para o gestor
  if (dias.length) {
    const pend = await contarPendencias(env, dias, usuarios, hoje, cfg.empresas), resumo = ALERTAS.resumo({ dias, usuarios, hoje }), desemp = ALERTAS.desempenho({ dias, usuarios, empresas: cfg.empresas, hoje });
    for (const g of usuarios.filter((u) => u.gestor)) {
      const A = ALERTAS.gestor({ dias, usuarios, empresas: cfg.empresas, resp: await lerRespostas(env, g.id), hoje });
      const av = lancou ? ALERTAS.aviso(resumo, A.length, pend) : avisoFechamento(resumo);
      if (av) { out.avisos += (await avisar(env, [g.id], { ...av, ir: 'alertas', tag: 'resumo' })).ok; out.gestores++; }
      ia.push(() => escrever(env, g.id, 'gestor', itensGestor(resumo, lancou, desemp, A), { nomes, max: 5 + desemp.length, dia: hoje }));
    }
    for (const m of usuarios.filter((u) => u.motorista && !u.gestor)) {
      const B = ALERTAS.motorista({ dias: dias.filter((d) => d.mot === m.id), resp: [], hoje }).filter((a) => a.tom === 'bom');
      const novo = B.find((a) => a.tipo === 'recorde' && a.ir.data === menos(hoje, 1)) || (new Date(hoje + 'T12:00:00Z').getUTCDay() === 1 ? B.find((a) => a.tipo === 'taxa_alta') : null);
      if (lancou && novo) { out.avisos += (await avisar(env, [m.id], { titulo: novo.titulo, texto: novo.fato + ' ' + novo.sug, ir: 'alertas', tag: 'elogio' })).ok; out.motoristas++; }
      ia.push(() => escrever(env, m.id, 'motorista', B, { max: 2, dia: hoje }));
    }
  }
  await env.DB.batch([env.DB.prepare("DELETE FROM alerta_textos WHERE em<datetime('now','-60 day')"), env.DB.prepare("DELETE FROM alerta_respostas WHERE em<datetime('now','-180 day')")]);
  for (const f of ia) await f().catch((e) => console.error('ia', e && e.message));
  return out;
}
