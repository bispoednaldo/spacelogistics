// CSV para Excel em português: separador ";" e decimais com vírgula; BOM para os acentos abrirem certo
const cel = (v: string | number) => {
  let t = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(t) && !/^-?[\d.,]+$/.test(t)) t = "'" + t; // texto digitado não vira fórmula
  return /[";\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
export const csv = (linhas: (string | number)[][]) => '\ufeff' + linhas.map((l) => l.map(cel).join(';')).join('\r\n') + '\r\n';
