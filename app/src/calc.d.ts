export type QuinzenaR = { mes: string; q: 1 | 2; ini: string; fim: string; ger: number; ent: number; dias: number; pago: boolean; valor: number | null; em: string; mot?: string };
declare const CALC: {
  aReceber(itens: { data: string; ger: number; ent: number }[], pagamentos: any[], hoje: string): { atual: QuinzenaR; anteriores: QuinzenaR[]; total: number };
  aPagar(itens: { mot: string; data: string; ger: number; ent: number }[], pagamentos: any[], hoje: string): (QuinzenaR & { mot: string })[];
  conferirDias(itens: { mot: string; data: string; dia: any }[]): { mot: string; data: string; motivos: string[] }[];
  diasHabituais(datas: string[], hoje: string): number[];
  quinzenaDe(k: string): { mes: string; q: 1 | 2; ini: string; fim: string };
  horas(ini: string, fim: string): number | null;
  projetarMes(itens: { mot: string; data: string; ganho: number }[], hoje: string, parados?: string[]): number | null;
  ausencia(datas: string[], hoje: string): { dias: number; ultimo: string; alerta: boolean } | null;
  resumoTexto(data: string, dia: any, nome?: string): string;
  nomeAuto(i: number): string;
  faixaMeta(p: number): 1 | 2 | 3 | 4;
  fmtH(h: number): string;
  somaHoras(L: number[]): number;
  fimDoDia(R: { ini?: string; fim?: string }[]): string;
  montarDia(k: string, rotas: any[], desp: any[], obs: string, old: any, ctx: any): any;
};
export default CALC;
