import type { Resposta, TextoIA } from './alertas';
export type Regra = { nome: string; dia: number; min: number; tipo: 'fixo' | 'todos' | 'pkg'; val: number; modo: 'acum' | 'cond'; ini?: string; fim?: string };
import type { Baixa, EmpPag, RegraPag } from './calc';
export type Empresa = { id: string; nome: string; un: number; fx: number; metaGanho: number; metaSuc: number; pg1?: number; pg2?: number; pag?: RegraPag | null; regras: Regra[] }; // regra de pagamento: ver lib/calc.js
export type Usuario = { id: string; email?: string; nome: string; gestor: boolean; motorista: boolean; veic: string; placa: string; emps: string[]; ativo: boolean };
export type Rota = { nome: string; emp: string; en?: string; mot?: string; mn?: string; un: number; fx: number; ent: number; fal: number; par: number; km: number; bex: number; ini: string; fim: string; hr?: number };
export type Desp = { cat: string; val: number };
export type Dia = { rotas: Rota[]; ent: number; fal: number; par: number; km: number; hr: number; ini: string; fim: string; bex: number; bon: number; gan: number; bonE: Record<string, number>; bonL: { m: string; e: string; v: number }[]; desp?: Desp[]; dep?: number; un?: number };
export type Registro = { mot: string; data: string; dia: Dia; v?: string };
export type Pedido = { id: string; mot: string; data: string; motivo: string; status: string };
export type Liberacao = { id: string; mot: string; escopo: string; ini: string; fim: string; expira: string };
export type MetaPessoal = { mes: number; pt: 'sem' | 'mes'; pv: number };
export type Pagamento = { mot: string; mes: string; q: 1 | 2; valor: number | null; em: string; por: string };
export type Boot = {
  hoje: string; agora: number; eu: Usuario; config: { empresas: Empresa[] }; cv?: string; usuarios: Usuario[]; desde: string; meses: string[];
  fechamento: { fechados: string[]; liberacoes: Liberacao[] }; pedidos: Pedido[]; dias: Registro[];
  // ausentes em boot antigo ou guardado no aparelho: tratar como indefinido
  metaPessoal?: MetaPessoal | null; pagamentos?: Pagamento[]; pagEmp?: Baixa[]; conferidos?: { mot: string; data: string; v: string }[];
  pgEmps?: EmpPag[]; // motorista: empresas que saíram do cadastro dele e ainda têm dias
  alertaTextos?: TextoIA[]; alertaRespostas?: Resposta[];
  recados?: Recado[]; recadosEnviados?: RecadoEnviado[];
};
export type Recado = { id: string; texto: string; de: string; em: string; lido: string | null };
export type RecadoEnviado = { id: string; texto: string; de: string; em: string; para: { mot: string; lido: string }[] };
