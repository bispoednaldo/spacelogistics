import AsyncStorage from '@react-native-async-storage/async-storage';
import { accessToken } from './auth';
import { SEM_LOGIN } from './config';

export class ApiErr extends Error {
  constructor(public tipo: 'rede' | 'sessao' | 'http', public codigo = '', public dados: any = {}) { super(codigo || tipo); }
}
let BASE = '';
export const setBase = (b: string) => { BASE = b.replace(/\/+$/, ''); };

export async function api(method: string, path: string, body?: unknown, repetiu = false): Promise<any> {
  let token: string | null = null;
  if (!SEM_LOGIN) {
    try { token = await accessToken(repetiu); } catch { throw new ApiErr('rede'); }
    if (!token) throw new ApiErr('sessao');
  }
  let r: Response;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    r = await fetch(`${BASE}/api${path}`, {
      method, signal: ctl.signal,
      headers: { 'x-app': '1', 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch { throw new ApiErr('rede'); } finally { clearTimeout(timer); }
  if (r.status === 401) { if (!repetiu && !SEM_LOGIN) return api(method, path, body, true); throw new ApiErr('sessao'); }
  // limite de envios ou falha do servidor: tratados como falta de rede, para nada sair da fila
  if (r.status === 429 || r.status >= 500) throw new ApiErr('rede', `http_${r.status}`);
  if (!(r.headers.get('content-type') || '').includes('json')) throw new ApiErr('sessao');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiErr('http', j.erro || `http_${r.status}`, j);
  return j;
}

const MSG: Record<string, string> = {
  email_invalido: 'E-mail inválido.', sem_perfil: 'Marque pelo menos um perfil.', motorista_sem_empresa: 'Associe pelo menos uma empresa ao motorista.',
  email_ja_cadastrado: 'Já existe um usuário com esse e-mail.', nao_remover_proprio_gestor: 'Você não pode tirar o seu próprio acesso de gestor.',
  ultimo_gestor: 'É preciso manter pelo menos um gestor ativo.', tem_registros: 'Este usuário tem registros. Desative-o em vez de excluir.',
  empresa_nao_liberada: 'Empresa não liberada para o motorista.', empresa_invalida: 'Empresa inexistente. Atualize os dados.', so_gestor: 'Apenas gestores podem fazer isso.',
  mes_fechado: 'Mês fechado. Peça ao gestor para liberar.', retroativo: 'Lançamento retroativo: peça ao gestor para liberar este dia.',
  motivo_obrigatorio: 'Informe o motivo.',
  data_ocupada: 'Já existe um registro na nova data. Abra-o para editar.', sem_rotas: 'Inclua ao menos uma rota.',
};
export const errMsg = (e: any) => e instanceof ApiErr
  ? e.tipo === 'rede' ? 'Sem conexão com o servidor. Tente de novo.' : e.tipo === 'sessao' ? 'Sua sessão expirou. Entre novamente.' : MSG[e.codigo] || `Não foi possível concluir (${e.codigo}).`
  : String(e?.message || e);

/* fila de envios sem internet, guardada no aparelho e separada por usuário */
export type Envio = { u: string; method: string; path: string; body?: unknown };
const OBK = 'pendentes';
export const fila = async (): Promise<Envio[]> => JSON.parse((await AsyncStorage.getItem(OBK)) || '[]');
let cadeia: Promise<unknown> = Promise.resolve();
const emOrdem = <T,>(f: () => Promise<T>): Promise<T> => { const p = cadeia.then(f, f); cadeia = p.catch(() => {}); return p; };

export const enfileirar = (x: Envio) => emOrdem(async () => AsyncStorage.setItem(OBK, JSON.stringify([...(await fila()), x])));
export const esvaziar = (u: string) => emOrdem(async () => {
  let enviados = 0; const recusados: string[] = [];
  for (;;) {
    const l = await fila(), i = l.findIndex((x) => x.u === u);
    if (i < 0) break;
    try { await api(l[i].method, l[i].path, l[i].body); enviados++; }
    catch (e) {
      if (!(e instanceof ApiErr) || e.tipo !== 'http') break;
      recusados.push(`${l[i].path.split('/').pop()}: ${errMsg(e)}`);
    }
    l.splice(i, 1);
    await AsyncStorage.setItem(OBK, JSON.stringify(l));
  }
  return { enviados, recusados };
});
