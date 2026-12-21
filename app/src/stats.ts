import CALC from './calc';
import type { Dia, Registro, Empresa } from './types';
import { somaDia } from './format';

// Mesmas contas da versão web (web/public/js/dados.js e form.js)
export type Soma = {
  dias: number; rotas: number; ger: number; ent: number; fal: number; par: number; hr: number; dep: number; liq: number; suc: number; bon: number;
  ppp: number; rh: number; rpar: number; pph: number; gerPar: number; hrPar: number;
};
export function somar(L: Registro[]): Soma {
  let ger = 0, ent = 0, fal = 0, par = 0, hr = 0, dep = 0, rotas = 0, bon = 0, gerPar = 0, hrPar = 0, liqPar = 0, liqHr = 0, entHr = 0;
  L.forEach(({ dia: d }) => {
    const g = +d.gan || 0, p = +d.par || 0, h = CALC.somaHoras([+d.hr || 0]), de = +(d.dep || 0);
    ger += g; ent += +d.ent || 0; fal += +d.fal || 0; par += p; hr += h; dep += de; rotas += d.rotas?.length || 0;
    bon += (+d.bon || 0) + (+d.bex || 0);
    // dia sem paradas (ou sem horas) não entra na conta por parada (ou por hora)
    if (p > 0) { gerPar += g; hrPar += h; liqPar += g - de; }
    if (h > 0) { liqHr += g - de; entHr += +d.ent || 0; }
  });
  return {
    dias: new Set(L.map((r) => r.data)).size, rotas, ger, ent, fal, par, hr, dep, liq: ger - dep, bon,
    suc: ent + fal ? ent / (ent + fal) : NaN, ppp: ent ? ger / ent : NaN, rh: hr ? liqHr / hr : NaN, rpar: par ? liqPar / par : NaN,
    pph: hr ? entHr / hr : NaN, gerPar, hrPar,
  };
}
// recorte do dia por empresa (ganho bruto: despesas são por dia, não por empresa)
export function daEmpresa(d: Dia, emp: string): Dia | null {
  const R = d.rotas.filter((r) => r.emp === emp);
  if (!R.length) return null;
  const s = (f: 'ent' | 'fal' | 'par' | 'hr' | 'bex') => R.reduce((a, r) => a + (+(r[f] || 0)), 0);
  const bon = +(d.bonE?.[emp] || 0);
  const gan = R.reduce((a, r) => a + r.ent * r.un + r.fx + r.bex, 0) + bon;
  return { ...d, rotas: R, ent: s('ent'), fal: s('fal'), par: s('par'), hr: CALC.somaHoras(R.map((r) => +(r.hr || 0))), bex: s('bex'), bon, gan, dep: 0, desp: [] };
}
export const recorte = (L: Registro[], emp?: string) => !emp ? L : L.flatMap((r) => { const d = daEmpresa(r.dia, emp); return d ? [{ ...r, dia: d }] : []; });
export function porEmpresa(L: Registro[], E: Empresa[]) {
  return E.map((e) => {
    const x = recorte(L, e.id);
    return { id: e.id, nome: e.nome, e, ...somar(x), tem: x.length > 0 };
  }).filter((x) => x.tem).sort((a, b) => b.ger - a.ger);
}
export function porMotorista(L: Registro[], nome: (id: string) => string) {
  return [...new Set(L.map((r) => r.mot))].map((id) => ({ id, nome: nome(id), ...somar(L.filter((r) => r.mot === id)) })).sort((a, b) => b.ger - a.ger);
}
// meta de sucesso = a das empresas, média ponderada pelos pacotes
export function metaSucesso(L: Registro[], E: Empresa[]) {
  const c = porEmpresa(L, E).filter((x) => x.e.metaSuc > 0), w = c.reduce((t, x) => t + x.ent + x.fal, 0);
  return !c.length ? 0 : w ? c.reduce((t, x) => t + x.e.metaSuc * (x.ent + x.fal), 0) / w : c.reduce((t, x) => t + x.e.metaSuc, 0) / c.length;
}
export const fmtH = CALC.fmtH; // mesma função da web e do servidor
export const plural = (n: number, um: string, varios: string) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ${n === 1 ? um : varios}`;

// Queda de volume: média de pacotes entregues por dia trabalhado nos últimos 7 dias contra os 28 dias anteriores.
// Só vale com pelo menos 3 dias trabalhados em cada período; devolve a queda (0 a 1) ou null.
export function quedaVolume(L: Registro[], hoje: string): { queda: number; m7: number; m28: number } | null {
  const a7 = somaDia(hoje, -6), a28 = somaDia(hoje, -34), b28 = somaDia(hoje, -7);
  const dias = new Map<string, { ent: number; tot: number }>();
  L.forEach((r) => {
    if (r.data < a28 || r.data > hoje) return;
    const x = dias.get(r.data) || { ent: 0, tot: 0 };
    x.ent += +r.dia.ent || 0; x.tot += (+r.dia.ent || 0) + (+r.dia.fal || 0);
    dias.set(r.data, x);
  });
  const med = (de: string, ate: string) => {
    const l = [...dias].filter(([k, x]) => k >= de && k <= ate && x.tot > 0).map(([, x]) => x.ent);
    return { n: l.length, m: l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN };
  };
  const r7 = med(a7, hoje), r28 = med(a28, b28);
  if (r7.n < 3 || r28.n < 3 || !(r28.m > 0)) return null;
  const queda = 1 - r7.m / r28.m;
  return queda >= 0.25 ? { queda, m7: r7.m, m28: r28.m } : null;
}
