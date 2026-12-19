import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { alvo, api, ApiErr, descartar, enfileirar, errMsg, esvaziar, fila, recusados, reenviar, setBase, type Recusado } from './api';
import * as auth from './auth';
import { API_PADRAO, SEM_LOGIN } from './config';
import type { Boot, Desp, Dia, Registro } from './types';
import { somaDia, ultimoDia } from './format';
import { esquecer, sujo } from './lembrar';

export const avisar = (titulo: string, texto = '') =>
  Platform.OS === 'web' ? globalThis.alert([titulo, texto].filter(Boolean).join('\n')) : Alert.alert(titulo, texto);
export const confirmar = (titulo: string, texto: string, ok: () => void) =>
  Platform.OS === 'web' ? (globalThis.confirm(`${titulo}\n${texto}`) && ok())
    : Alert.alert(titulo, texto, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Confirmar', style: 'destructive', onPress: ok }]);

type Feito = { method: string; path: string; body?: any; v?: string };
const aplicarEnvios = (dias: Registro[], feitos: Feito[]) => feitos.reduce((L, f) => {
  const a = alvo(f.path);
  if (!a) return L;
  const resto = L.filter((r) => !(r.mot === a.mot && (r.data === a.data || r.data === a.de)));
  return f.method === 'DELETE' ? resto : [...resto, { mot: a.mot, data: a.data, dia: f.body as Dia, v: f.v } as Registro];
}, dias);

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
  const [pausa, setPausa] = useState<'' | 'sessao' | 'sem_acesso' | 'inativo'>(''); // por que os envios guardados não saem
  const uid = useRef('');
  const skew = useRef(0);
  const carregados = useRef(new Set<string>());
  const epoca = useRef(0); // muda ao sair: cargas em andamento são ignoradas
  const carregando = useRef(0);

  const lerPend = async (u: string) => {
    setPend((await fila()).filter((x) => x.u === u));
    setRecus((await recusados()).filter((x) => x.u === u));
  };
  const aplicar = useCallback(async (b: Boot) => {
    setDesp(JSON.parse((await AsyncStorage.getItem('desp_' + b.eu.id)) || '{}'));
    setModoMot(b.eu.gestor && b.eu.motorista && (await AsyncStorage.getItem('modo_' + b.eu.id)) === 'motorista');
    await lerPend(b.eu.id);
    if (b.eu.email) { await AsyncStorage.setItem('ultimo_email', b.eu.email); setUltimo(b.eu.email); }
    await AsyncStorage.removeItem('saiu');
    // mesma pessoa: os meses antigos já lidos continuam na tela enquanto são conferidos de novo (sem piscar "vazio")
    if (uid.current !== b.eu.id) { uid.current = b.eu.id; setExtras([]); setMesesOk([]); setMesesErro({}); }
    setBoot(b); carregados.current = new Set(); setFase('pronto');
  }, []);

  const carregar = useCallback(async () => {
    const e0 = epoca.current, saiu = () => e0 !== epoca.current;
    carregando.current++;
    try {
      let b: Boot = await api('GET', '/boot');
      if (saiu()) return;
      const r = await esvaziar(b.eu.id);
      if (r.sessaoVencida) { setPausa('sessao'); setFase('login'); return; }
      setPausa(r.pausa);
      if (r.naoAceitos) avisar('Um envio não foi aceito', 'Ele ficou guardado. Resolva na tela Início.');
      // se a segunda leitura falhar, o que acabou de ser enviado não pode sumir da tela
      if (r.enviados) b = await api('GET', '/boot').catch(() => ({ ...b, dias: aplicarEnvios(b.dias, r.feitos) }));
      if (saiu()) return;
      skew.current = b.agora - Date.now();
      await AsyncStorage.setItem('boot', JSON.stringify(b));
      setOffline(false); await aplicar(b);
    } catch (e) {
      if (saiu()) return;
      if (e instanceof ApiErr && e.tipo === 'sessao') { setFase('login'); return; }
      if (e instanceof ApiErr && e.tipo === 'rede') {
        const c = await AsyncStorage.getItem('boot');
        if (c) { setOffline(true); await aplicar(JSON.parse(c)); return; }
      }
      const c = e instanceof ApiErr ? e.codigo : '';
      if (c === 'sem_acesso' || c === 'inativo') await AsyncStorage.removeItem('boot');
      setErro(c === 'sem_acesso' ? `Acesso não liberado para ${(e as ApiErr).dados.email}. Peça ao gestor para cadastrar este e-mail.`
        : c === 'inativo' ? 'Seu acesso está desativado. Fale com o gestor.' : errMsg(e));
      setFase('erro');
    } finally { carregando.current--; }
  }, [aplicar]);

  useEffect(() => {
    (async () => {
      const b = (await AsyncStorage.getItem('base')) || API_PADRAO;
      setBase(b); setBaseState(b);
      setUltimo((await AsyncStorage.getItem('ultimo_email')) || '');
      const saiu = await AsyncStorage.getItem('saiu'); // quem saiu volta pela tela de entrada
      if (SEM_LOGIN || (!saiu && b && (await auth.accessToken().catch(() => 'offline')))) await carregar(); else setFase('login');
    })();
  }, [carregar]);
  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => { if (st === 'active' && fase === 'pronto' && !sujo.v && !carregando.current) carregar(); });
    return () => s.remove();
  }, [fase, carregar]);

  // sem internet: tenta reenviar sozinho enquanto houver envio guardado
  useEffect(() => {
    if (fase !== 'pronto' || !pend.length) return;
    const t = setInterval(() => { if (AppState.currentState === 'active' && !sujo.v && !carregando.current) carregar(); }, 30000);
    return () => clearInterval(t);
  }, [fase, pend.length, carregar]);

  const login = async (url: string, limpar = false) => {
    const b = url.trim().replace(/\/+$/, '');
    if (!/^https:\/\/[^\s/]+$/.test(b)) throw new Error('Informe o endereço completo, começando com https://');
    try { await auth.entrar(b, limpar); }
    catch (e: any) { throw /network|fetch/i.test(String(e?.message)) ? new Error('Sem conexão. Verifique a internet e tente de novo.') : e; }
    await AsyncStorage.removeItem('boot'); // nunca mostrar os dados de outra pessoa
    uid.current = '';
    await AsyncStorage.setItem('base', b); setBase(b); setBaseState(b);
    setFase('abrindo'); await carregar();
  };
  const sair = async () => {
    epoca.current++;
    // a sessão fica guardada para "Acessar novamente"; "Entrar com outro e-mail" é que a apaga
    await AsyncStorage.setItem('saiu', '1');
    await AsyncStorage.multiRemove(['boot', 'modo']);
    esquecer();
    uid.current = ''; setMesesOk([]); setMesesErro({}); setPausa('');
    setBoot(null); setExtras([]); setDesp({}); setPend([]); setRecus([]);
    setModoMot(false); setOffline(false); setErro(''); carregados.current = new Set();
    setFase('login');
  };
  const acessarDeNovo = async (url: string) => {
    let token: string | null = null;
    try { token = await auth.accessToken(true); } catch { throw new Error('Sem conexão. Verifique a internet e tente de novo.'); }
    if (!token) return login(url); // sessão vencida: passa pelo login (código no e-mail, se o Access pedir)
    await AsyncStorage.removeItem('saiu');
    setFase('abrindo'); await carregar();
  };
  const trocarConta = async (url: string) => {
    // a sessão guardada só é substituída se o novo login terminar: cancelar não perde o acesso anterior
    await login(url, true);
  };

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
  const versao = (mot: string, k: string) => {
    const p = [...pend].reverse().find((x) => alvo(x.path)?.key === `${mot}|${k}`);
    if (p) return p.v;
    const r = [...extras, ...(boot?.dias || [])].find((x) => x.mot === mot && x.data === k);
    return r ? r.v : '0';
  };
  const mandar = async (method: string, path: string, body?: unknown, v?: string) => {
    await enfileirar({ u: eu!.id, method, path, body, v });
    await lerPend(eu!.id);
    const r = await esvaziar(eu!.id);
    setPausa(r.pausa);
    if (r.naoAceitos) avisar('O servidor não aceitou o envio', 'Ele ficou guardado. Resolva na tela Início.');
    if ((await fila()).some((x) => x.u === eu!.id)) {
      await lerPend(eu!.id);
      if (r.pausa === 'sessao') avisar('Sessão expirada', 'O envio ficou guardado neste aparelho. Entre de novo para enviá-lo.');
      else if (r.pausa) avisar('Envio guardado', r.pausa === 'inativo' ? 'Seu acesso está desativado. Fale com o gestor; o envio fica guardado.' : 'Seu acesso não está liberado. Fale com o gestor; o envio fica guardado.');
      else { setOffline(true); avisar('Guardado no aparelho', 'Será enviado quando a conexão voltar.'); }
    }
    else await carregar();
    return !r.naoAceitos;
  };
  const salvarDia = async (mot: string, k: string, dia: Dia, despesas: Desp[], antiga?: string, v?: string) => {
    if (!gestor && mot === eu!.id) await guardarDesp(k, despesas, antiga);
    // mudança de data vai num pedido só: o servidor nunca apaga o antigo sem gravar o novo
    await mandar('PUT', `/dias/${mot}/${k}${antiga && antiga !== k ? `?de=${antiga}` : ''}`, { ...dia, desp: [], dep: 0 }, v ?? versao(mot, antiga || k)); // despesas nunca vão ao servidor
  };
  const excluirDia = async (mot: string, k: string, v?: string) => {
    // as despesas só saem do aparelho se o servidor não recusar a exclusão
    const ok = await mandar('DELETE', `/dias/${mot}/${k}`, undefined, v ?? versao(mot, k));
    if (ok && !gestor && mot === eu!.id) await guardarDesp(k, []);
  };

  const resolver = async (id: string, usar: boolean) => {
    if (usar) { await reenviar(id); await esvaziar(eu!.id); } else await descartar(id);
    await lerPend(eu!.id); await carregar();
  };
  // mês fechado / retroativo: o motorista só edita o que o gestor liberou (o servidor confere)
  const travado = (k: string, mot: string) => {
    if (!boot || boot.eu.gestor) return false; // como o servidor: quem é gestor nunca fica travado, mesmo no modo motorista
    if (!boot.fechamento.fechados.includes(k.slice(0, 7)) && k >= hoje()) return false;
    return !boot.fechamento.liberacoes.some((l) => (l.mot === '*' || l.mot === mot) && k >= l.ini && k <= l.fim && new Date(l.expira.replace(' ', 'T') + 'Z') > new Date());
  };
  // ações do gestor: exigem conexão
  const acao = async (method: string, path: string, body?: unknown) => {
    try { const r = await api(method, path, body); await carregar(); return r; }
    catch (e) { avisar('Não foi possível concluir', errMsg(e)); return null; }
  };
  // botão "Enviar agora" do selo do cabeçalho
  const enviarAgora = async () => {
    if (!eu) return;
    const r = await esvaziar(eu.id);
    setPausa(r.pausa); await lerPend(eu.id);
    if (r.sessaoVencida) { setPausa('sessao'); avisar('Sessão expirada', 'Entre de novo para enviar o que está guardado.'); return; }
    await carregar();
  };
  const trocarModo = async (mot: boolean) => { await AsyncStorage.setItem('modo_' + eu!.id, mot ? 'motorista' : 'gestor'); setModoMot(mot); };

  return { fase, erro, boot, eu: eu!, gestor, modoMot, trocarModo, empresas, registros, desp, restaurarDesp, copiaDesp, pend, recus, pausa, enviarAgora, mesEstado, resolver, versao, offline, base, ultimo, login, sair, acessarDeNovo, trocarConta, carregar,
    hoje, garantirMes, nome, salvarDia, excluirDia, travado, acao, ontem: () => somaDia(hoje(), -1) };
}
const Ctx = createContext<ReturnType<typeof useStore>>(null as any);
export const StoreProvider = ({ children }: { children: React.ReactNode }) => <Ctx.Provider value={useStore()}>{children}</Ctx.Provider>;
export const useApp = () => useContext(Ctx);
