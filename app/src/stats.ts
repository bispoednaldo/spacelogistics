import type { Dia, Registro, Empresa } from './types';

// Mesmas contas da versão web (web/public/js/dados.js e form.js)
export type Soma = {
  dias: number; rotas: number; ger: number; ent: number; fal: number; par: number; hr: number; dep: number; liq: number; suc: number; bon: number;
  ppp: number; rh: number; rpar: number; pph: number; gerPar: number; hrPar: number;
};
export function somar(L: Registro[]): Soma {
  let ger = 0, ent = 0, fal = 0, par = 0, hr = 0, dep = 0, rotas = 0, bon = 0, gerPar = 0, hrPar = 0, liqPar = 0, liqHr = 0, entHr = 0;
  L.forEach(({ dia: d }) => {
    const g = +d.gan || 0, p = +d.par || 0, h = +d.hr || 0, de = +(d.dep || 0);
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
  return { ...d, rotas: R, ent: s('ent'), fal: s('fal'), par: s('par'), hr: s('hr'), bex: s('bex'), bon, gan, dep: 0, desp: [] };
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
export const fmtH = (h: number) => { const m = Math.round((h || 0) * 60); return `${Math.floor(m / 60)}h ${m % 60}min`; };
export const plural = (n: number, um: string, varios: string) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ${n === 1 ? um : varios}`;
