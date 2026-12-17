import type { Dia, Registro, Empresa } from './types';

export type Soma = { dias: number; ger: number; ent: number; fal: number; par: number; hr: number; dep: number; liq: number; suc: number };
export function somar(L: Registro[]): Soma {
  const s = { dias: new Set(L.map((r) => r.data)).size, ger: 0, ent: 0, fal: 0, par: 0, hr: 0, dep: 0, liq: 0, suc: NaN };
  L.forEach(({ dia: d }) => { s.ger += +d.gan || 0; s.ent += +d.ent || 0; s.fal += +d.fal || 0; s.par += +d.par || 0; s.hr += +d.hr || 0; s.dep += +(d.dep || 0); });
  s.liq = s.ger - s.dep;
  s.suc = s.ent + s.fal ? s.ent / (s.ent + s.fal) : NaN;
  return s;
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
export function porEmpresa(L: Registro[], E: Empresa[]) {
  return E.map((e) => {
    const x = L.map((r) => { const d = daEmpresa(r.dia, e.id); return d ? { ...r, dia: d } : null; }).filter(Boolean) as Registro[];
    return { id: e.id, nome: e.nome, e, ...somar(x), tem: x.length > 0 };
  }).filter((x) => x.tem).sort((a, b) => b.ger - a.ger);
}
export function porMotorista(L: Registro[], nome: (id: string) => string) {
  return [...new Set(L.map((r) => r.mot))].map((id) => ({ id, nome: nome(id), ...somar(L.filter((r) => r.mot === id)) })).sort((a, b) => b.ger - a.ger);
}
