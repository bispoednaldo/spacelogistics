import AsyncStorage from '@react-native-async-storage/async-storage';
import { accessToken } from './auth';
import { SEM_LOGIN } from './config';

export class ApiErr extends Error {
  constructor(public tipo: 'rede' | 'sessao' | 'http', public codigo = '', public dados: any = {}) { super(codigo || tipo); }
}
let BASE = '';
export const setBase = (b: string) => { BASE = b.replace(/\/+$/, ''); };

export async function api(method: string, path: string, body?: unknown, repetiu = false, cab?: Record<string, string>): Promise<any> {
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
      headers: { 'x-app': '1', 'content-type': 'application/json', ...cab, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch { throw new ApiErr('rede'); } finally { clearTimeout(timer); }
  if (r.status === 401) { if (!repetiu && !SEM_LOGIN) return api(method, path, body, true, cab); throw new ApiErr('sessao'); }
  // limite de envios ou falha do servidor (503 acesso_indisponivel quando o servidor não obtém as chaves do Access, e qualquer 5xx):
  // é falta de rede/servidor, nunca sessão vencida: não renova o acesso, não sai da conta e a fila continua
  if (r.status === 429 || r.status >= 500) throw new ApiErr('rede', (await r.json().catch(() => ({}))).erro || `http_${r.status}`);
  if (!(r.headers.get('content-type') || '').includes('json')) throw new ApiErr('sessao');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiErr('http', j.erro || `http_${r.status}`, j);
  return j;
}

export const MSG: Record<string, string> = {
  email_invalido: 'E-mail inválido.', sem_perfil: 'Marque pelo menos um perfil.', motorista_sem_empresa: 'Associe pelo menos uma empresa ao motorista.',
  email_ja_cadastrado: 'Já existe um usuário com esse e-mail.', nao_remover_proprio_gestor: 'Você não pode tirar o seu próprio acesso de gestor.',
  ultimo_gestor: 'É preciso manter pelo menos um gestor ativo.', tem_registros: 'Este usuário tem registros. Desative-o em vez de excluir.',
  empresa_nao_liberada: 'Empresa não liberada para o motorista.', empresa_invalida: 'Empresa inexistente. Atualize os dados.', so_gestor: 'Apenas gestores podem fazer isso.',
  mes_fechado: 'Mês fechado. Peça ao gestor para liberar.', retroativo: 'Lançamento retroativo: peça ao gestor para liberar este dia.',
  recado_texto: 'Escreva a mensagem, com até 300 caracteres.', recado_destino: 'Escolha ao menos um motorista.', recado_invalido: 'Não foi possível enviar. Tente de novo.',
  motivo_obrigatorio: 'Informe o motivo.',
  conflito: 'Este dia foi alterado em outro aparelho. Abra-o de novo e confira.',
  conflito_config: 'As empresas foram alteradas por outra pessoa enquanto você editava. Os dados foram atualizados: abra a empresa de novo e refaça a sua alteração.',
  grande: 'Arquivo grande demais.', backup_invalido: 'Backup inválido.', nao_precisa_de_liberacao: 'Este dia já pode ser editado: não é preciso pedir liberação.', data_invalida: 'Data inválida.', pedido_inexistente: 'Este pedido já foi respondido.',
  conferencia_invalida: 'Não foi possível marcar a conferência. Atualize os dados.', nao_encontrado: 'Este registro não existe mais. Os dados foram atualizados.',
  empresas_vazias: 'Não é possível salvar sem nenhuma empresa. Mantenha ao menos uma.', empresa_repetida: 'Há duas empresas com o mesmo identificador. Revise o cadastro.',
  caminho_invalido: 'Endereço inválido.', muitos_pedidos: 'Você já tem muitos pedidos abertos. Aguarde o gestor responder.',
  horario_invalido: 'Horário inválido. Use de 00:00 a 23:59.', jornada_impossivel: 'As rotas somam mais de 24 horas. Confira início e término.', data_futura: 'Essa data ainda não chegou.',
  erro_interno: 'O servidor não conseguiu gravar este envio.', config_invalida: 'Configuração inválida. Atualize os dados.',
  aparelho_invalido: 'Não foi possível registrar este aparelho. Tente de novo.', pago_invalido: 'Selecione ao menos um motorista.',
  pagamento_mudou: 'Este pagamento mudou em outro lugar. Atualize os dados.', periodo_aberto: 'Este período ainda não terminou.', empresa_inexistente: 'Empresa não encontrada. Atualize os dados.',
  mes_futuro: 'Esse mês ainda não começou.', motorista_inexistente: 'Motorista não encontrado. Atualize os dados.', meta_invalida: 'Meta inválida. Confira os valores.', periodo_invalido: 'Período da meta inválido.',
    data_ocupada: 'Já existe um registro na nova data. Abra-o para editar.', sem_rotas: 'Inclua ao menos uma rota.',
};
export const errMsg = (e: any) => e instanceof ApiErr
  ? e.tipo === 'rede' ? 'Sem conexão com o servidor. Tente de novo.' : e.tipo === 'sessao' ? 'Sua sessão expirou. Entre novamente.' : MSG[e.codigo] || (typeof e.dados?.msg === 'string' && e.dados.msg) || `Não foi possível concluir (${e.codigo}).`
  : String(e?.message || e);

/* fila de envios sem internet, guardada no aparelho e separada por usuário.
   v = versão do dia em que o envio se baseou; o servidor recusa (409) se o dia mudou depois. */
export type Envio = { q?: string; u: string; method: string; path: string; body?: any; v?: string; falhas?: number };
export type Recusado = Envio & { id: string; erro: string; msg: string; servidor: any; vs?: string; mot: string; data: string };
const OBK = 'pendentes', RBK = 'recusados';
const ler = async <X,>(k: string): Promise<X[]> => JSON.parse((await AsyncStorage.getItem(k)) || '[]');
const gravar = (k: string, l: unknown[]) => AsyncStorage.setItem(k, JSON.stringify(l));
export const fila = () => ler<Envio>(OBK);
export const recusados = () => ler<Recusado>(RBK);
// duas filas de espera separadas: a do aparelho dura milissegundos; a da rede pode demorar e não segura quem só quer guardar
const emOrdem = () => { let cadeia: Promise<unknown> = Promise.resolve(); return <T,>(f: () => Promise<T>): Promise<T> => { const p = cadeia.then(f, f); cadeia = p.catch(() => {}); return p; }; };
const noDisco = emOrdem(), umEnvioPorVez = emOrdem();

export const alvo = (path: string) => {
  const x = /^\/dias\/([^/]+)\/(\d{4}-\d\d-\d\d)(?:\?de=(\d{4}-\d\d-\d\d))?$/.exec(path);
  return x ? { mot: x[1], data: x[2], de: x[3] || '', key: `${x[1]}|${x[2]}`, base: `${x[1]}|${x[3] || x[2]}` } : null;
};
const comV = (x: Envio) => (x.v == null ? x.path : `${x.path}${x.path.includes('?') ? '&' : '?'}v=${encodeURIComponent(x.v)}`);

const novoQ = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// guarda no aparelho e devolve o número do envio; nunca espera a rede
export const enfileirar = async (x: Envio) => { const q = novoQ(); await noDisco(async () => gravar(OBK, [...(await fila()), { ...x, q }])); return q; };
export const descartar = (id: string) => noDisco(async () => gravar(RBK, (await recusados()).filter((x) => x.id !== id)));
export const reenviar = (id: string) => noDisco(async () => {
  const x = (await recusados()).find((y) => y.id === id);
  if (!x) return;
  // em conflito, "usar o meu" passa a partir da versão que está no servidor
  await gravar(OBK, [...(await fila()), { q: novoQ(), u: x.u, method: x.method, path: x.path, body: x.body, v: x.erro === 'conflito' ? x.vs : x.v }]);
  await gravar(RBK, (await recusados()).filter((y) => y.id !== id));
});

export const esvaziar = (u: string) => umEnvioPorVez(async () => {
  let enviados = 0, naoAceitos = 0, sessaoVencida = false;
  const motivos: string[] = []; // mensagem de cada envio recusado, para avisar com clareza
  let pausa: '' | 'sessao' | 'sem_acesso' | 'inativo' = '';
  const feitos: { method: string; path: string; body?: any; v?: string }[] = [];
  // fila gravada por versão anterior do app: ganha número
  await noDisco(async () => { const l = await fila(); if (l.some((x) => !x.q)) await gravar(OBK, l.map((x) => (x.q ? x : { ...x, q: novoQ() }))); });
  for (;;) {
    // a fila é relida a cada envio: um lançamento pode ter entrado enquanto o anterior ia pela rede
    const item = (await fila()).find((x) => x.u === u);
    if (!item) break;
    const a = alvo(item.path);
    try {
      const r = await api(item.method, comV(item), item.body);
      enviados++;
      feitos.push({ method: item.method, path: item.path, body: r?.dia || item.body, v: r?.v });
      const v: string | undefined = item.method === 'DELETE' ? '0' : r?.v;
      await noDisco(async () => {
        const l = (await fila()).filter((x) => x.q !== item.q);
        // o que ainda está na fila para o mesmo dia passa a partir da versão nova
        if (a && v != null) l.forEach((x) => {
          const b = alvo(x.path);
          if (!b || x.u !== u) return;
          if (b.base === a.key) x.v = v; else if (a.de && b.base === `${a.mot}|${a.de}`) x.v = '0';
        });
        await gravar(OBK, l);
      });
    } catch (e0) {
      let e = e0;
      if (e instanceof ApiErr && e.codigo === 'erro_interno') { // falha que se repete no mesmo envio não pode travar a fila
        const falhas = (item.falhas || 0) + 1;
        await noDisco(async () => gravar(OBK, (await fila()).map((x) => (x.q === item.q ? { ...x, falhas } : x))));
        if (falhas < 5) break;
        e = new ApiErr('http', 'erro_interno');
      }
      if (e instanceof ApiErr && e.tipo === 'sessao') { sessaoVencida = true; pausa = 'sessao'; }
      // sessão, acesso removido ou desativado: não é erro do envio. A fila pausa e o item continua guardado
      if (e instanceof ApiErr && e.tipo === 'http' && (e.codigo === 'sem_acesso' || e.codigo === 'inativo')) pausa = e.codigo;
      if (pausa || !(e instanceof ApiErr) || e.tipo !== 'http') break;
      // recusado: sai da fila e fica guardado, junto com o que dependia dele
      const erro = e;
      const guardado = (x: Envio): Recusado => {
        const b = alvo(x.path);
        return { ...x, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, erro: erro.codigo, msg: errMsg(erro), servidor: erro.dados?.atual || null, vs: erro.dados?.v, mot: b?.mot || '', data: b?.data || '' };
      };
      await noDisco(async () => {
        const fora = [guardado(item)];
        const l = (await fila()).filter((x) => { if (x.q === item.q) return false; const b = alvo(x.path); if (!a || x.u !== u || !b || b.base !== a.key) return true; fora.push(guardado(x)); return false; });
        await gravar(RBK, [...(await recusados()), ...fora]); // primeiro guarda, depois tira da fila: se o app fechar no meio, nada some
        await gravar(OBK, l);
        naoAceitos += fora.length; motivos.push(errMsg(erro));
      });
    }
  }
  return { enviados, naoAceitos, sessaoVencida, feitos, pausa, motivos };
});
