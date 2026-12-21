declare const CALC: {
  horas(ini: string, fim: string): number | null;
  projetarMes(itens: { mot: string; data: string; ganho: number }[], hoje: string): number | null;
  ausencia(datas: string[], hoje: string): { dias: number; ultimo: string; alerta: boolean } | null;
  resumoTexto(data: string, dia: any, nome?: string): string;
  nomeAuto(i: number): string;
  fmtH(h: number): string;
  somaHoras(L: number[]): number;
  fimDoDia(R: { ini?: string; fim?: string }[]): string;
  montarDia(k: string, rotas: any[], desp: any[], obs: string, old: any, ctx: any): any;
};
export default CALC;
