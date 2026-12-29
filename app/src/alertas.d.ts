export type Alerta = { tipo: string; alvo: string; chave: string; marca: string; tom: 'bom' | 'atencao' | 'info'; peso: number; titulo: string; fato: string; ctx: string[]; sug: string; local?: boolean; ir: { tela: 'dia' | 'motorista' | 'empresa' | 'inicio' | 'desempenho' | 'dias' | 'meta' | 'liberacoes'; id?: string; mot?: string; data?: string } };
export type Resumo = { chave: string; marca: string; data: string; titulo: string; dia: string; linhas: { t: string; x: string; valor?: boolean; tela?: boolean }[]; obs: string[]; vazio: boolean };
export type Desempenho = { alvo: string; chave: string; marca: string; nome: string; nivel: 'bom' | 'ruim' | 'misto' | 'igual' | 'menos' | 'novo' | 'parado'; rotulo: string; periodo: string; itens: { k: string; rot: string; v: string; antes: string; tom: '' | 'bom' | 'ruim' }[]; ctx: string[]; sug: string; ia: boolean };
export type Resposta = { tipo: string; alvo: string; chave: string; resp: 'resolvido' | 'inutil'; motivo?: string; em: string };
export type TextoIA = { chave: string; marca: string; contexto: string; sugestao: string };
declare const ALERTAS: {
  gestor(e: { dias: { mot: string; data: string; dia: any }[]; usuarios: any[]; empresas: any[]; resp: Resposta[]; hoje: string; vencendo?: number }): Alerta[];
  desempenho(e: { dias: { mot: string; data: string; dia: any }[]; usuarios: any[]; empresas: any[]; hoje: string }): Desempenho[];
  motorista(e: { dias: { data: string; dia: any }[]; meta?: number; desp?: { data: string; cat: string; val: number }[] | null; resp: Resposta[]; hoje: string }): Alerta[];
  resumo(e: { dias: { mot: string; data: string; dia: any }[]; usuarios: any[]; hoje: string }): Resumo;
  aviso(r: Resumo, alertas: number, pend: number): { titulo: string; texto: string };
  texto(a: { chave: string; marca: string; ctx: string[]; sug: string }, textos?: TextoIA[]): { contexto: string; sugestao: string; ia: boolean };
  ROTULO: Record<Alerta['ir']['tela'], string>;
  MOTIVOS: [string, string][];
  nomeMotivo(m: string): string;
};
export default ALERTAS;
