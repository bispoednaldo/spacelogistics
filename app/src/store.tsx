import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { alvo, api, ApiErr, descartar, enfileirar, errMsg, esvaziar, fila, recusados, reenviar, setBase, type Recusado } from './api';
import * as auth from './auth';
import { API_PADRAO, SEM_LOGIN } from './config';
import { baseAceita, escolherBase } from './loginLogica';
import { versaoDoDia } from './registroLogica';
import CALC, { type Baixa } from './calc';
import { montarPendencias, type Pendencias } from './pendencias';
import ALERTAS, { type Alerta, type Resposta } from './alertas';
import { chaveRota, lerRota, type RotaAtual } from './rotaAtual';
import type { Boot, Desp, Dia, MetaPessoal, Pagamento, Registro } from './types';
import { somaDia, ultimoDia } from './format';
import { esquecer, sujo } from './lembrar';
import { aoSair, soltarOutroDono } from './notificacoes';

// último aviso de erro/envio: o Alert some ao tocar fora ou ao trocar de tela, então o texto completo
// e a hora ficam também na tela Início até a pessoa fechar
export type UltAviso = { titulo: string; texto: string; em: number };
let ultAviso: UltAviso | null = null;
const ouvAviso = new Set<() => void>();
export const limparUltAviso = () => { ultAviso = null; ouvAviso.forEach((f) => f()); };
export const useUltAviso = () => {
  const [, f] = useState(0);
  useEffect(() => { const o = () => f((n) => n + 1); ouvAviso.add(o); return () => { ouvAviso.delete(o); }; }, []);
  return ultAviso;
};
export const avisar = (titulo: string, texto = '') => {
  ultAviso = { titulo, texto, em: Date.now() }; ouvAviso.forEach((f) => f());
  return Platform.OS === 'web' ? globalThis.alert([titulo, texto].filter(Boolean).join('\n')) : Alert.alert(titulo, texto, [{ text: 'Fechar' }], { cancelable: false });
};
export const confirmar = (titulo: string, texto: string, ok: () => void, rotulo = 'Confirmar') =>
  Platform.OS === 'web' ? (globalThis.confirm(`${titulo}\n${texto}`) && ok())
    : Alert.alert(titulo, texto, [{ text: 'Cancelar', style: 'cancel' }, { text: rotulo, style: rotulo === 'Confirmar' ? 'destructive' : 'default', onPress: ok }], { cancelable: false });

type Feito = { method: string; path: string; body?: any; v?: string };
const aplicarEnvios = (dias: Registro[], feitos: Feito[]) => feitos.reduce((L, f) => {
  const a = alvo(f.path);
  if (!a) return L;
  const resto = L.filter((r) => !(r.mot === a.mot && (r.data === a.data || r.data === a.de)));
  return f.method === 'DELETE' ? resto : [...resto, { mot: a.mot, data: a.data, dia: f.body as Dia, v: f.v } as Registro];
}, dias);

const MSG_SESSAO = 'O login terminou, mas o servidor não reconheceu o acesso. Tente entrar de novo; se repetir, avise o gestor.';
const normMeta = (o: any): MetaPessoal => ({ mes: Math.max(0, +o?.mes || 0), pt: o?.pt === 'mes' ? 'mes' : 'sem', pv: Math.max(0, Math.round(+o?.pv || 0)) });
const lerJson = async (k: string) => { try { return JSON.parse((await AsyncStorage.getItem(k)) || 'null'); } catch { return null; } };
// mensagem do servidor (400 {erro, campo, msg}) quando houver
const msgErro = (e: any) => (e instanceof ApiErr && e.dados?.msg ? String(e.dados.msg) : errMsg(e));

type Fase = 'abrindo' | 'login' | 'pronto' | 'erro';
function useStore() {
  const [fase, setFase] = useState<Fase>('abrindo');
  const [erro, setErro] = useState('');
  const [boot, setBoot] = useState<Boot | null>(null);
  const [extras, setExtras] = useState<Registro[]>([]); // meses fora dos 90 dias, sob demanda
  const [desp, setDesp] = useState<Record<string, Desp[]>>({});
  const [pend, setPend] = useState<{ path: string; method: string; body?: any; v?: string }[]>([]);
  const [recus, setRecus] = useState<Recusado[]>([]);
  const [offline, setOffline] = useState(false);
  const [modoMot, setModoMot] = useState(false);
  const [base, setBaseState] = useState(API_PADRAO);
  const [ultimo, setUltimo] = useState(''); // e-mail do último acesso neste aparelho
  const [mesesOk, setMesesOk] = useState<string[]>([]); // meses fora dos 90 dias já lidos do servidor
  const [mesesErro, setMesesErro] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState<MetaPessoal | null>(null); // meta pessoal (servidor, ou local se ainda não enviada)
  const [metaPend, setMetaPend] = useState(false); // meta guardada só neste aparelho, aguardando envio
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]), [pagEmp, setPagEmp] = useState<Baixa[]>([]); // baixas antigas (quinzena inteira) e por empresa
  const [pausa, setPausa] = useState<'' | 'sessao' | 'sem_acesso' | 'inativo'>(''); // por que os envios guardados não saem
  const [rota, setRota] = useState<RotaAtual | null>(null); // rota em andamento (só neste aparelho, uma por usuário)
  const uid = useRef('');
  const skew = useRef(0);
  const carregados = useRef(new Set<string>());
  const epoca = useRef(0); // muda ao sair: cargas em andamento são ignoradas
  const carregando = useRef(0);

  const lerPend = async (u: string) => {
    setPend((await fila()).filter((x) => x.u === u));
    setRecus((await recusados()).filter((x) => x.u === u));
  };
  // Meta pessoal: o servidor é a fonte. Uma meta guardada offline é reenviada na próxima carga; a meta antiga
  // do aparelho (AsyncStorage 'meta_<id>') é migrada uma única vez, se o servidor não tiver nenhuma.
  const sincMeta = async (b: Boot, online: boolean) => {
    const id = b.eu.id, kp = 'metapend_' + id, km = 'metamig_' + id;
    let pend: MetaPessoal | null = (await lerJson(kp)) ? normMeta(await lerJson(kp)) : null;
    let srv: MetaPessoal | null | undefined = b.metaPessoal === undefined ? undefined : b.metaPessoal ? normMeta(b.metaPessoal) : null;
    let aviso = '';
    if (online && pend) {
      try { srv = normMeta(await api('PUT', '/meta-pessoal', pend)); await AsyncStorage.removeItem(kp); pend = null; }
      catch (e) { if (e instanceof ApiErr && e.tipo === 'http') { await AsyncStorage.removeItem(kp); pend = null; aviso = msgErro(e); } }
    }
    const migrada = !!(await AsyncStorage.getItem(km));
    const antiga = !migrada ? await lerJson('meta_' + id) : null;
    if (online && !pend && srv === null && !migrada) {
      const m = antiga ? normMeta(antiga) : null;
      if (!m || (m.mes <= 0 && m.pv <= 0)) await AsyncStorage.setItem(km, '1');
      else try { srv = normMeta(await api('PUT', '/meta-pessoal', m)); await AsyncStorage.setItem(km, '1'); } catch (e) { if (e instanceof ApiErr && e.tipo === 'http') await AsyncStorage.setItem(km, '1'); }
    }
    if (online && srv && !migrada) await AsyncStorage.setItem(km, '1');
    const efetiva = pend || srv || (!migrada && antiga ? normMeta(antiga) : null);
    return { efetiva, pend: !!pend, aviso, srv };
  };
  const aplicar = useCallback(async (b: Boot, m?: { efetiva: MetaPessoal | null; pend: boolean }) => {
    setDesp(JSON.parse((await AsyncStorage.getItem('desp_' + b.eu.id)) || '{}'));
    setModoMot(b.eu.gestor && b.eu.motorista && (await AsyncStorage.getItem('modo_' + b.eu.id)) === 'motorista');
    await lerPend(b.eu.id);
    let rt: RotaAtual | null = null;
    try { rt = lerRota(await AsyncStorage.getItem(chaveRota(b.eu.id))); } catch { /* sem rota guardada */ }
    setRota(rt);
    if (b.eu.email) { await AsyncStorage.setItem('ultimo_email', b.eu.email); setUltimo(b.eu.email); }
    await AsyncStorage.removeItem('saiu');
    soltarOutroDono(b.eu.id); // aparelho que recebia avisos de outra pessoa
    // mesma pessoa: os meses antigos já lidos continuam na tela enquanto são conferidos de novo (sem piscar "vazio")
    if (uid.current !== b.eu.id) { uid.current = b.eu.id; setExtras([]); setMesesOk([]); setMesesErro({}); }
    if (!m) { // sem internet (boot guardado): o que está guardado no aparelho vale
      const pend = await lerJson('metapend_' + b.eu.id), antiga = !(await AsyncStorage.getItem('metamig_' + b.eu.id)) ? await lerJson('meta_' + b.eu.id) : null;
      m = { efetiva: pend ? normMeta(pend) : b.metaPessoal ? normMeta(b.metaPessoal) : antiga ? normMeta(antiga) : null, pend: !!pend };
    }
    setMeta(m.efetiva); setMetaPend(m.pend); setPagamentos(b.pagamentos || []); setPagEmp(b.pagEmp || []);
    setBoot(b); carregados.current = new Set(); setFase('pronto');
  }, []);

  const ultimaCarga = useRef(0);
  const carregar = useCallback(async (): Promise<'sessao' | undefined> => {
    const e0 = epoca.current, saiu = () => e0 !== epoca.current;
    carregando.current++;
    try {
      let b: Boot = await api('GET', '/boot');
      if (saiu()) return;
      const r = await esvaziar(b.eu.id);
      if (r.sessaoVencida) { setPausa('sessao'); setFase('login'); return 'sessao'; }
      setPausa(r.pausa);
      if (r.naoAceitos) avisar('Um envio não foi aceito', `${r.motivos[0] ? r.motivos[0] + ' ' : ''}Ele ficou guardado em "não aceitos". Resolva na tela Início.`);
      // se a segunda leitura falhar, o que acabou de ser enviado não pode sumir da tela
      if (r.enviados) b = await api('GET', '/boot').catch(() => ({ ...b, dias: aplicarEnvios(b.dias, r.feitos) }));
      if (saiu()) return;
      skew.current = b.agora - Date.now();
      const m = await sincMeta(b, true);
      if (saiu()) return;
      if (m.srv !== undefined && m.srv !== null && !m.pend) b = { ...b, metaPessoal: m.srv };
      try { const j = JSON.stringify(b); if (j.length <= 1500000) await AsyncStorage.setItem('boot', j); else await AsyncStorage.removeItem('boot'); } catch { /* cache cheio: segue sem guardar */ }
      setOffline(false); ultimaCarga.current = Date.now(); await aplicar(b, m);
      if (m.aviso) avisar('A meta não foi aceita', m.aviso);
    } catch (e) {
      if (saiu()) return;
      if (e instanceof ApiErr && e.tipo === 'sessao') { setFase('login'); return 'sessao'; }
      if (e instanceof ApiErr && e.tipo === 'rede') {
        let cb: Boot | null = null;
        try { const c = await AsyncStorage.getItem('boot'); cb = c ? JSON.parse(c) : null; } catch { cb = null; }
        if (cb) { setOffline(true); await aplicar(cb); return; }
      }
      const c = e instanceof ApiErr ? e.codigo : '';
      if (c === 'sem_acesso' || c === 'inativo') await AsyncStorage.removeItem('boot');
      setErro(c === 'sem_acesso' ? `Acesso não liberado para ${(e as ApiErr).dados.email}. Peça ao gestor para cadastrar este e-mail.`
        : c === 'inativo' ? 'Seu acesso está desativado. Fale com o gestor.' : errMsg(e));
      setFase('erro');
    } finally { carregando.current--; }
  }, [aplicar]);

  // fim do login (também quando retomado após o app ter sido fechado pelo Android): guarda o endereço e carrega os dados
  const concluirLogin = async (b: string) => {
    await AsyncStorage.removeItem('boot'); // nunca mostrar os dados de outra pessoa
    uid.current = '';
    await AsyncStorage.setItem('base', b); setBase(b); setBaseState(b);
    setFase('abrindo');
    if ((await carregar()) === 'sessao') throw new Error(MSG_SESSAO);
  };
  const retomandoRef = useRef(false);
  const tentarRetomar = async (): Promise<boolean> => {
    if (retomandoRef.current) return false;
    retomandoRef.current = true;
    try {
      const b = await auth.retomarLogin();
      if (!b) return false;
      await concluirLogin(b);
      return true;
    } catch (e: any) { setFase('login'); avisar('Login não concluído', String(e?.message || e)); return true; }
    finally { retomandoRef.current = false; }
  };
  useEffect(() => {
    const f = () => { if (fase === 'login' || fase === 'erro') tentarRetomar(); };
    const un = auth.assinarLinkSolto(f);
    const s = AppState.addEventListener('change', (st) => { if (st === 'active') f(); });
    return () => { un(); s.remove(); };
  }, [fase]);

  useEffect(() => {
    (async () => {
      // com endereço padrão do app, ele manda: o endereço salvo diferente é ignorado e apagado (e a sessão do domínio antigo também)
      const salvo = await AsyncStorage.getItem('base');
      const esc = escolherBase(API_PADRAO, salvo);
      if (esc.limparSalvo) { await AsyncStorage.removeItem('base'); await auth.sair().catch(() => {}); await AsyncStorage.removeItem('boot'); }
      const b = esc.base;
      setBase(b); setBaseState(b);
      setUltimo((await AsyncStorage.getItem('ultimo_email')) || '');
      // login que ficou em andamento no navegador (o Android pode ter matado o app): conclui se o link de retorno chegou
      if (await tentarRetomar()) return;
      const saiu = await AsyncStorage.getItem('saiu'); // quem saiu volta pela tela de entrada
      const e0 = epoca.current, entra = SEM_LOGIN || (!saiu && b && (await auth.accessToken().catch(() => 'offline')));
      if (e0 !== epoca.current) return; // cancelou a espera: não tira a pessoa da tela de entrada
      if (entra) await carregar(); else setFase('login');
    })();
  }, [carregar]);
  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => { if (st === 'active' && fase === 'pronto' && !sujo.v && !carregando.current && Date.now() - ultimaCarga.current >= 60000) carregar(); });
    return () => s.remove();
  }, [fase, carregar]);

  // sem internet: tenta reenviar sozinho enquanto houver envio guardado
  useEffect(() => {
    if (fase !== 'pronto' || !(pend.length || metaPend)) return;
    const t = setInterval(() => { if (AppState.currentState === 'active' && !sujo.v && !carregando.current) carregar(); }, 30000);
    return () => clearInterval(t);
  }, [fase, pend.length, metaPend, carregar]);

  const login = async (url: string, limpar = false) => {
    const b = (API_PADRAO || url).trim().replace(/\/+$/, '');
    if (!/^https:\/\/[^\s/]+$/.test(b)) throw new Error('Informe o endereço completo, começando com https://');
    if (!baseAceita(b, API_PADRAO, await AsyncStorage.getItem('base'))) throw new Error('Endereço não reconhecido. Use o endereço do aplicativo no Cloudflare Pages (termina em .pages.dev).');
    try { await auth.entrar(b, limpar); }
    catch (e: any) { throw /network|fetch/i.test(String(e?.message)) ? new Error('Sem conexão. Verifique a internet e tente de novo.') : e; }
    await concluirLogin(b);
  };
  const sair = async () => {
    if (uid.current) aoSair(uid.current); // tira este aparelho dos avisos, sem segurar a saída
    epoca.current++;
    // a sessão fica guardada para "Acessar novamente"; "Entrar com outro e-mail" é que a apaga
    await AsyncStorage.setItem('saiu', '1');
    await AsyncStorage.removeItem('boot');
    esquecer(); limparUltAviso(); // o aviso de erro é de quem saiu
    uid.current = ''; setMesesOk([]); setMesesErro({}); setPausa('');
    setBoot(null); setMeta(null); setMetaPend(false); setPagamentos([]); setExtras([]); setDesp({}); setRota(null); setPend([]); setRecus([]);
    setModoMot(false); setOffline(false); setErro(''); carregados.current = new Set();
    setFase('login');
  };
  const acessarDeNovo = async (url: string) => {
    let token: string | null = null;
    try { token = await auth.accessToken(true); } catch { throw new Error('Sem conexão. Verifique a internet e tente de novo.'); }
    if (!token) return login(url); // sessão vencida: passa pelo login (código no e-mail, se o Access pedir)
    await AsyncStorage.removeItem('saiu');
    setFase('abrindo');
    if ((await carregar()) === 'sessao') throw new Error(MSG_SESSAO);
  };
  // abertura demorada: deixa o usuário voltar à tela de entrada em vez de esperar sem fim
  const cancelarEntrada = () => { epoca.current++; setErro(''); setFase('login'); };
  const trocarConta = async (url: string) => {
    // a sessão guardada só é substituída se o novo login terminar: cancelar não perde o acesso anterior
    await login(url, true);
  };

  const agora = () => Date.now() + skew.current; // instante corrigido pelo relógio do servidor
  const hoje = () => new Date(Date.now() + skew.current - 3 * 3600e3).toISOString().slice(0, 10);
  const eu = boot?.eu;
  const gestor = !!(eu?.gestor && !modoMot);
  const empresas = boot?.config.empresas || [];

  // registros do servidor + o que ainda está na fila + despesas do aparelho (só para o próprio motorista)
  const registros = useMemo(() => {
    if (!boot) return [] as Registro[];
    const m = new Map<string, Registro>();
    [...boot.dias, ...extras].forEach((r) => m.set(r.data + '|' + r.mot, r));
    pend.forEach((p) => {
      const x = /^\/dias\/([^/]+)\/(\d{4}-\d\d-\d\d)(?:\?de=(\d{4}-\d\d-\d\d))?$/.exec(p.path);
      if (!x) return;
      if (x[3]) m.delete(x[3] + '|' + x[1]);
      if (p.method === 'DELETE') m.delete(x[2] + '|' + x[1]); else m.set(x[2] + '|' + x[1], { mot: x[1], data: x[2], dia: p.body as Dia });
    });
    return [...m.values()]
      .filter((r) => gestor || r.mot === boot.eu.id)
      .map((r) => {
        if (gestor || r.mot !== boot.eu.id) return r;
        const d = desp[r.data] || [];
        return { ...r, dia: { ...r.dia, desp: d, dep: d.reduce((a, x) => a + x.val, 0) } };
      })
      .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  }, [boot, extras, pend, desp, gestor]);

  // o que pede ação do gestor (Início, Pendências, Dias e edição do dia)
  const hojeK = hoje();
  const baixas = useMemo(() => CALC.juntaPagamentos(pagamentos, pagEmp), [pagamentos, pagEmp]);
  // um item por motorista, empresa e período. O motorista só tem os dias dele
  const pagLista = useMemo(() => CALC.pagamentos(gestor ? registros : registros.filter((r) => r.mot === eu?.id), baixas, [...(boot?.config.empresas || []), ...(boot?.pgEmps || [])], hojeK), [registros, baixas, boot, gestor, eu, hojeK]);
  const pendencias = useMemo<Pendencias>(() => montarPendencias(boot && gestor
    ? { registros, pedidos: boot.pedidos, fechados: boot.fechamento.fechados, conferidos: boot.conferidos || [], usuarios: boot.usuarios, pagar: pagLista.filter((p) => p.vence), desde: boot.desde, hoje: hojeK }
    : { registros: [], pedidos: [], fechados: [], conferidos: [], usuarios: [], pagar: [], desde: '', hoje: hojeK }), [boot, registros, pagLista, gestor, hojeK]);
  // alertas: o gestor responde no servidor; o motorista, só neste aparelho (podem citar despesas, que não saem daqui)
  const [respLocal, setRespLocal] = useState<Resposta[]>([]);
  const idEu = boot?.eu.id;
  useEffect(() => { setRespLocal([]); if (idEu) AsyncStorage.getItem('alertas_' + idEu).then((t) => { const L = JSON.parse(t || '[]'); if (Array.isArray(L)) setRespLocal(L); }).catch(() => { /* sem respostas guardadas */ }); }, [idEu]);
  const alertas = useMemo<Alerta[]>(() => {
    if (!boot) return [];
    if (gestor) return ALERTAS.gestor({ dias: registros, usuarios: boot.usuarios, empresas: boot.config.empresas, resp: boot.alertaRespostas || [], hoje: hojeK,
      vencendo: boot.fechamento.liberacoes.filter((l) => { const t = +new Date(l.expira.replace(' ', 'T') + 'Z') - Date.now(); return t > 0 && t < 864e5; }).length });
    if (!boot.eu.motorista) return [];
    return ALERTAS.motorista({ dias: registros.filter((r) => r.mot === boot.eu.id), meta: meta?.mes || 0, desp: Object.entries(desp).flatMap(([data, L]) => L.map((d) => ({ data, cat: d.cat, val: d.val }))), resp: respLocal, hoje: hojeK });
  }, [boot, registros, gestor, hojeK, meta, desp, respLocal]);
  // a semana de cada motorista pelos quatro pontos: dias, pacotes, insucessos e taxa
  const desempenhos = useMemo(() => (boot && gestor ? ALERTAS.desempenho({ dias: registros, usuarios: boot.usuarios, empresas: boot.config.empresas, hoje: hojeK }) : []), [boot, registros, gestor, hojeK]);
  const resumoDia = useMemo(() => (boot && gestor && registros.length ? ALERTAS.resumo({ dias: registros, usuarios: boot.usuarios, hoje: hojeK }) : null), [boot, registros, gestor, hojeK]);
  const motivosDe = (mot: string, k: string) => pendencias.conferir.find((c) => c.mot === mot && c.data === k)?.motivos;

  // meses fora dos 90 dias do boot são lidos sob demanda; mesEstado diz se já dá para mostrar o mês
  const garantirMes = useCallback(async (mes: string, forcar = false) => {
    if (!boot || !boot.desde || mes + '-01' >= boot.desde) return;
    if (forcar) carregados.current.delete(mes);
    if (carregados.current.has(mes)) return;
    carregados.current.add(mes);
    setMesesErro((e) => { if (!(mes in e)) return e; const n = { ...e }; delete n[mes]; return n; });
    const e0 = epoca.current;
    try {
      const r = await api('GET', `/dias?de=${mes}-01&ate=${mes}-${ultimoDia(mes)}`);
      if (e0 !== epoca.current) return;
      setExtras((x) => [...x.filter((y) => !y.data.startsWith(mes)), ...r.dias]);
      setMesesOk((l) => (l.includes(mes) ? l : [...l, mes]));
    } catch (e) {
      carregados.current.delete(mes);
      if (e0 === epoca.current) setMesesErro((x) => ({ ...x, [mes]: errMsg(e) }));
    }
  }, [boot]);
  const mesEstado = (mes: string): { estado: 'ok' | 'carregando' | 'erro'; erro: string } => {
    if (!boot || !boot.desde || mes + '-01' >= boot.desde || mesesOk.includes(mes)) return { estado: 'ok', erro: '' };
    return mesesErro[mes] ? { estado: 'erro', erro: mesesErro[mes] } : { estado: 'carregando', erro: '' };
  };

  // cópia de segurança das despesas: no máximo uma por semana, guarda as 4 últimas (só neste aparelho)
  const copiaSemanal = async (id: string, atual: Record<string, Desp[]>) => {
    if (!Object.keys(atual).length) return;
    const L: { em: string; d: Record<string, Desp[]> }[] = JSON.parse((await AsyncStorage.getItem('despcopias_' + id)) || '[]');
    const agora = hoje();
    if (L[0] && Date.parse(agora) - Date.parse(L[0].em) < 7 * 864e5) return;
    await AsyncStorage.setItem('despcopias_' + id, JSON.stringify([{ em: agora, d: atual }, ...L].slice(0, 4)));
  };
  const copiaDesp = async () => (JSON.parse((await AsyncStorage.getItem('despcopias_' + eu!.id)) || '[]') as { em: string; d: Record<string, Desp[]> }[])[0];
  const nome = (id: string) => boot?.usuarios.find((u) => u.id === id)?.nome || 'Motorista';
  const guardarDesp = async (k: string, L: Desp[], antiga?: string) => {
    if (!eu) return;
    await copiaSemanal(eu.id, desp);
    const n = { ...desp };
    if (antiga && antiga !== k) delete n[antiga];
    if (L.length) n[k] = L; else delete n[k];
    await AsyncStorage.setItem('desp_' + eu.id, JSON.stringify(n)); setDesp(n);
  };
  const restaurarDesp = async (d: Record<string, Desp[]>) => {
    await copiaSemanal(eu!.id, desp);
    const n = { ...desp, ...d };
    await AsyncStorage.setItem('desp_' + eu!.id, JSON.stringify(n)); setDesp(n);
  };

  // envio de dia: entra na fila antes de tentar a rede, para não se perder se o app fechar
  // versão do dia que está na tela: a do servidor ou, se ainda há envio na fila, a base dele
  const versao = (mot: string, k: string) => versaoDoDia(pend, [...extras, ...(boot?.dias || [])], mot, k);
  // o dia e a versão dele lidos no mesmo instante (mesma tela): o envio sempre parte da versão do dia que foi somado
  const diaEVersao = (mot: string, k: string | null): { dia?: Dia; v?: string } => k ? { dia: registros.find((r) => r.data === k && r.mot === mot)?.dia, v: versao(mot, k) } : {};
  // o que o servidor acabou de aceitar entra na tela e na cópia do aparelho antes de reler tudo: se a releitura falhar, o dia não some
  const mostrarFeitos = async (feitos: Feito[]) => {
    if (!feitos.length) return;
    const f = (b: Boot): Boot => ({ ...b, dias: aplicarEnvios(b.dias, feitos) }), desde = boot?.desde || '';
    setExtras((L) => aplicarEnvios(L, feitos).filter((r) => r.data < desde || L.includes(r)));
    setBoot((b) => (b ? f(b) : b)); await atualizarCache(f);
  };
  const mandar = async (method: string, path: string, body?: unknown, v?: string) => {
    const q = await enfileirar({ u: eu!.id, method, path, body, v });
    await lerPend(eu!.id);
    const r = await esvaziar(eu!.id), recusado = (await recusados()).some((x) => x.q === q); // pode ter saído por outro envio em andamento
    setPausa(r.pausa); await mostrarFeitos(r.feitos);
    if (r.naoAceitos) avisar('O servidor não aceitou o envio', `${r.motivos[0] ? r.motivos[0] + ' ' : ''}Nada foi perdido: o lançamento ficou guardado em "não aceitos". Resolva na tela Início.`);
    if ((await fila()).some((x) => x.u === eu!.id)) {
      await lerPend(eu!.id);
      if (r.pausa === 'sessao') avisar('Sessão expirada', 'O envio ficou guardado neste aparelho. Entre de novo para enviá-lo.');
      else if (r.pausa) avisar('Envio guardado', r.pausa === 'inativo' ? 'Seu acesso está desativado. Fale com o gestor; o envio fica guardado.' : 'Seu acesso não está liberado. Fale com o gestor; o envio fica guardado.');
      else { setOffline(true); avisar('Guardado no aparelho', 'Será enviado quando a conexão voltar.'); }
      return !recusado;
    }
    else await carregar();
    return !recusado;
  };
  const salvarDia = async (mot: string, k: string, dia: Dia, despesas: Desp[], antiga?: string, v?: string) => {
    if (!gestor && mot === eu!.id) await guardarDesp(k, despesas, antiga);
    // mudança de data vai num pedido só: o servidor nunca apaga o antigo sem gravar o novo. Devolve se já está no servidor
    const ok = await mandar('PUT', `/dias/${mot}/${k}${antiga && antiga !== k ? `?de=${antiga}` : ''}`, { ...dia, desp: [], dep: 0 }, v ?? versao(mot, antiga || k)); // despesas nunca vão ao servidor
    return ok && !(await fila()).some((x) => x.u === eu!.id);
  };
  const excluirDia = async (mot: string, k: string, v?: string) => {
    // as despesas só saem do aparelho se o servidor não recusar a exclusão
    const ok = await mandar('DELETE', `/dias/${mot}/${k}`, undefined, v ?? versao(mot, k));
    if (ok && !gestor && mot === eu!.id) await guardarDesp(k, []);
  };

  const resolver = async (id: string, usar: boolean) => {
    if (usar) { await reenviar(id); await mostrarFeitos((await esvaziar(eu!.id)).feitos); } else await descartar(id);
    await lerPend(eu!.id); await carregar();
  };
  // mês fechado / retroativo: o motorista só edita o que o gestor liberou (o servidor confere)
  const travado = (k: string, mot: string) => {
    if (!boot || boot.eu.gestor) return false; // como o servidor: quem é gestor nunca fica travado, mesmo no modo motorista
    if (!boot.fechamento.fechados.includes(k.slice(0, 7)) && k >= hoje()) return false;
    return !boot.fechamento.liberacoes.some((l) => (l.mot === '*' || l.mot === mot) && k >= l.ini && k <= l.fim && new Date(l.expira.replace(' ', 'T') + 'Z') > new Date());
  };
  // ações do gestor: exigem conexão
  const acao = async (method: string, path: string, body?: unknown, cab?: Record<string, string>) => {
    try { const r = await api(method, path, body, false, cab); await carregar(); return r; }
    catch (e) { avisar('Não foi possível concluir', errMsg(e)); if (e instanceof ApiErr && e.codigo === 'conflito_config') await carregar(); return null; }
  };
  // botão "Enviar agora" do selo do cabeçalho
  const enviarAgora = async () => {
    if (!eu) return;
    const r = await esvaziar(eu.id);
    setPausa(r.pausa); await mostrarFeitos(r.feitos); await lerPend(eu.id);
    if (r.sessaoVencida) { setPausa('sessao'); avisar('Sessão expirada', 'Entre de novo para enviar o que está guardado.'); return; }
    await carregar();
  };
  // atualiza o boot guardado no aparelho (para o que foi salvo valer também ao abrir sem internet)
  const atualizarCache = async (f: (b: Boot) => Boot) => {
    const c = await lerJson('boot');
    if (c) await AsyncStorage.setItem('boot', JSON.stringify(f(c)));
  };
  // salva a meta pessoal no servidor; sem conexão, guarda no aparelho e reenvia na próxima carga
  const salvarMeta = async (nova: MetaPessoal): Promise<{ ok: boolean; local?: boolean; msg?: string }> => {
    const n = normMeta(nova), kp = 'metapend_' + eu!.id;
    try {
      const r = normMeta(await api('PUT', '/meta-pessoal', n));
      await AsyncStorage.removeItem(kp); await AsyncStorage.setItem('metamig_' + eu!.id, '1');
      await atualizarCache((b) => ({ ...b, metaPessoal: r }));
      setMeta(r); setMetaPend(false);
      return { ok: true };
    } catch (e) {
      if (e instanceof ApiErr && e.tipo === 'http') return { ok: false, msg: msgErro(e) };
      await AsyncStorage.setItem(kp, JSON.stringify(n));
      setMeta(n); setMetaPend(true);
      return { ok: true, local: true, msg: e instanceof ApiErr && e.tipo === 'sessao' ? 'Sua sessão expirou. Entre novamente para enviá-la.' : '' };
    }
  };
  // dia fora do padrão: "Está certo" (ok) ou "Desfazer". Vale para a versão do dia que o gestor viu
  const conferir = async (mot: string, data: string, v: string, ok: boolean): Promise<boolean> => {
    try {
      await api('PUT', '/conferencias', { mot, data, v, ok });
      const f = (b: Boot): Boot => ({ ...b, conferidos: [...(b.conferidos || []).filter((x) => !(x.mot === mot && x.data === data)), ...(ok ? [{ mot, data, v }] : [])] });
      setBoot((b) => (b ? f(b) : b)); await atualizarCache(f);
      return true;
    } catch (e) {
      avisar('Não foi possível concluir', errMsg(e));
      if (e instanceof ApiErr && e.tipo === 'http') await carregar(); // o dia mudou ou foi excluído
      return false;
    }
  };
  // mensagens do gestor para os motoristas (não entram na fila: sem conexão, mostra o erro)
  const mudarBoot = async (f: (b: Boot) => Boot) => { setBoot((b) => (b ? f(b) : b)); await atualizarCache(f); };
  const enviarRecado = async (id: string, para: string[], texto: string): Promise<{ ok: boolean; semAviso: string[]; msg?: string }> => {
    try { const r = await api('POST', '/recados', { id, para, texto }); await mudarBoot((b) => ({ ...b, recadosEnviados: r.recadosEnviados })); return { ok: true, semAviso: r.semAviso || [] }; }
    catch (e) { return { ok: false, semAviso: [], msg: msgErro(e) }; }
  };
  const apagarRecado = async (id: string) => {
    try { const r = await api('DELETE', `/recados/${id}`); await mudarBoot((b) => ({ ...b, recadosEnviados: r.recadosEnviados })); }
    catch (e) { avisar('Não foi possível apagar', errMsg(e)); }
  };
  const lerRecado = async (id: string) => {
    try { const r = await api('PUT', `/recados/${id}/lido`); await mudarBoot((b) => ({ ...b, recados: (b.recados || []).map((x) => (x.id === id ? { ...x, lido: r.lido } : x)) })); }
    catch (e) { avisar('Não foi possível concluir', errMsg(e)); if (e instanceof ApiErr && e.tipo === 'http') await carregar(); }
  };
  // resp: 'resolvido' | 'inutil' | '' (desfaz)
  const responderAlerta = async (a: Alerta, resp: Resposta['resp'] | '', motivo = ''): Promise<boolean> => {
    try {
      if (gestor) {
        const r = await api('PUT', '/alertas', { chave: a.chave, tipo: a.tipo, alvo: a.alvo, resp, motivo });
        const f = (b: Boot): Boot => ({ ...b, alertaRespostas: r.respostas });
        setBoot((b) => (b ? f(b) : b)); await atualizarCache(f);
      } else {
        const L = respLocal.filter((x) => x.chave !== a.chave); if (resp) L.push({ tipo: a.tipo, alvo: a.alvo, chave: a.chave, resp, em: hoje() });
        await AsyncStorage.setItem('alertas_' + eu!.id, JSON.stringify(L.slice(-120))); setRespLocal(L.slice(-120));
      }
      return true;
    } catch (e) { avisar('Não foi possível concluir', gestor ? errMsg(e) : 'Sem espaço neste aparelho.'); return false; }
  };
  // rota em andamento: grava antes de mostrar; null apaga
  const salvarRota = async (r: RotaAtual | null) => {
    const k = chaveRota(eu!.id);
    try { if (r) await AsyncStorage.setItem(k, JSON.stringify(r)); else await AsyncStorage.removeItem(k); setRota(r); return true; }
    catch { avisar('Não foi possível guardar a rota', 'Sem espaço neste aparelho. Anote o horário e lance o dia pelo botão +.'); return false; }
  };
  // baixa por empresa e período (gestor, exige conexão), uma ou várias numa transação só. Sem valor: vale o ganho bruto
  const baixar = async (itens: { mot: string; emp: string; ini: string; fim: string; bruto?: number; valor?: number; mais?: number; antes?: number }[], pago: boolean): Promise<{ ok: boolean; marcados: number; msg?: string }> => {
    try {
      const r = await api('PUT', '/pagamentos/empresa', { pago, itens });
      setPagEmp(r.pagEmp); await atualizarCache((b) => ({ ...b, pagEmp: r.pagEmp }));
      return { ok: true, marcados: +r.marcados || 0 };
    } catch (e) { return { ok: false, marcados: 0, msg: msgErro(e) }; }
  };
  const desfazerBaixa = async (p: Baixa): Promise<{ ok: boolean; msg?: string }> => {
    if (p.emp != null) return baixar([{ mot: p.mot, emp: p.emp, ini: p.ini, fim: p.fim }], false);
    try { // baixa antiga, da quinzena inteira
      const r = await api('PUT', '/pagamentos', { mot: p.mot, mes: p.mes, q: p.q, pago: false });
      const f = (L: Pagamento[]) => [...L.filter((x) => !(x.mot === p.mot && x.mes === p.mes)), ...(r.pagamentos as Pagamento[])];
      setPagamentos(f); await atualizarCache((b) => ({ ...b, pagamentos: f(b.pagamentos || []) }));
      return { ok: true };
    } catch (e) { return { ok: false, msg: msgErro(e) }; }
  };
  const trocarModo = async (mot: boolean) => { await AsyncStorage.setItem('modo_' + eu!.id, mot ? 'motorista' : 'gestor'); setModoMot(mot); };

  return { fase, erro, boot, eu: eu!, gestor, modoMot, trocarModo, empresas, registros, desp, restaurarDesp, copiaDesp, pend, recus, pausa, enviarAgora, mesEstado, resolver, versao, offline, base, ultimo, login, sair, acessarDeNovo, trocarConta, cancelarEntrada, carregar,
    hoje, agora, rota, salvarRota, alertas, resumoDia, desempenhos, responderAlerta, enviarRecado, apagarRecado, lerRecado, pendencias, motivosDe, conferir, garantirMes, nome, diaEVersao, meta, metaPend, salvarMeta, pagLista, baixas, baixar, desfazerBaixa, salvarDia, excluirDia, travado, acao, ontem: () => somaDia(hoje(), -1) };
}
const Ctx = createContext<ReturnType<typeof useStore>>(null as any);
export const StoreProvider = ({ children }: { children: React.ReactNode }) => <Ctx.Provider value={useStore()}>{children}</Ctx.Provider>;
export const useApp = () => useContext(Ctx);
