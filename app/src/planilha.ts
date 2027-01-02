import * as XLSX from 'xlsx';

const CUR = '"R$" #,##0.00';
type Cel = string | number | null | { t: 'n'; f: string; v: number };
// planilha .xlsx com uma aba por tabela (como a versão web): Resumo, Dias, Rotas e, para o motorista, Despesas com total e % por tipo
export function xlsxRelatorio(a: { titulo: string; faixa: string; sub: string; resumo: [string, number | string, string?][]; dias: { cab: string[]; linhas: Cel[][]; fmt: (string | undefined)[] };
  rotas: { cab: string[]; linhas: Cel[][]; fmt: (string | undefined)[] }; despesas?: { k: string; cat: string; val: number }[]; desempenho?: { nome: string; cab: string[]; linhas: Cel[][]; fmt: (string | undefined)[] } }): Uint8Array {
  const wb = XLSX.utils.book_new();
  const fmt = (ws: XLSX.WorkSheet, col: number, z: string, r0: number, r1: number) => { for (let r = r0; r <= r1; r++) { const c = ws[XLSX.utils.encode_cell({ r, c: col })]; if (c && c.t === 'n') c.z = z; } };
  const A: Cel[][] = [[a.titulo], ['Período', a.faixa], ['Gerado em', new Date().toLocaleDateString('pt-BR')], ...(a.sub ? [['Escopo', a.sub] as Cel[]] : []), [], ['Indicador', 'Valor'], ...a.resumo.map(([l, v]) => [l, v] as Cel[])];
  const w1 = XLSX.utils.aoa_to_sheet(A as any[][]);
  const r0 = A.length - a.resumo.length;
  a.resumo.forEach(([, , z], i) => { const c = w1[XLSX.utils.encode_cell({ r: r0 + i, c: 1 })]; if (c && c.t === 'n' && z) c.z = z; });
  w1['!cols'] = [{ wch: 30 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, w1, 'Resumo');
  const folha = (nome: string, t: typeof a.dias, larg: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet([t.cab, ...t.linhas] as any[][]);
    t.fmt.forEach((z, c) => { if (z) fmt(ws, c, z, 1, t.linhas.length); });
    ws['!cols'] = larg.map((wch) => ({ wch }));
    if (t.linhas.length) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ r: 0, c: 0 }, { r: t.linhas.length, c: t.cab.length - 1 }) };
    XLSX.utils.book_append_sheet(wb, ws, nome);
  };
  folha('Dias', a.dias, a.dias.cab.map((c) => (c === 'Data' ? 12 : /Motorista|Empresa/.test(c) ? 22 : /Entregues|Insucessos|Horas/.test(c) ? 11 : 14)));
  if (a.desempenho) folha(a.desempenho.nome, a.desempenho, [26, 16, 12, 12, 10, 14, 14]);
  folha('Rotas', a.rotas, [12, 22, 8, 9, 9, 10, 10, 11, 12, 13, 14, 12, 8, 20]);
  if (a.despesas) {
    // tabela própria de despesas: Data | Tipo | Valor | %, com total em fórmula
    const D = a.despesas, m = D.length, tt = D.reduce((t, d) => t + d.val, 0);
    const linhas: Cel[][] = D.map((d, i) => [`${d.k.slice(8)}/${d.k.slice(5, 7)}/${d.k.slice(0, 4)}`, d.cat, d.val, { t: 'n', f: `IF(C$${m + 2}=0,0,C${i + 2}/C$${m + 2})`, v: tt ? d.val / tt : 0 }]);
    if (m) linhas.push(['Total', '', { t: 'n', f: `SUM(C2:C${m + 1})`, v: tt }, { t: 'n', f: `SUM(D2:D${m + 1})`, v: tt ? 1 : 0 }]);
    const ws = XLSX.utils.aoa_to_sheet([['Data', 'Tipo', 'Valor', '%'], ...linhas] as any[][]);
    fmt(ws, 2, CUR, 1, m + 1); fmt(ws, 3, '0.00%', 1, m + 1);
    ws['!cols'] = [{ wch: 12 }, { wch: 28 }, { wch: 14 }, { wch: 10 }];
    if (m) ws['!autofilter'] = { ref: `A1:D${m + 1}` };
    XLSX.utils.book_append_sheet(wb, ws, 'Despesas');
  }
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
}
