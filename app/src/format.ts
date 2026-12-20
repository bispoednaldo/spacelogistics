const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
// Formatação própria: o Intl varia entre aparelhos Android
export const num = (n: number, casas = 0) => {
  const v = isFinite(n) ? n : 0;
  const [i, d] = Math.abs(v).toFixed(casas).split('.');
  return (v < 0 && Number(Math.abs(v).toFixed(casas)) !== 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? ',' + d : '');
};
export const brl = (n: number) => 'R$ ' + num(n, 2);
export const pct = (n: number) => (isFinite(n) ? num(n * 100, 2) + '%' : '—');
export const parseBR = (x: string) => {
  let t = String(x || '').replace(/[\sR$%]/g, '');
  if (!t) return 0;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 1.500 é mil e quinhentos
  const v = parseFloat(t);
  return isFinite(v) ? v : 0;
};
export const dbr = (k: string) => k.slice(8, 10) + '/' + k.slice(5, 7);
export const dataBR = (k: string) => `${dbr(k)}/${k.slice(0, 4)}`;
export const deBR = (t: string): string | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const k = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(k + 'T12:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === k ? k : null;
};
export const semana = (k: string) => SEM[new Date(k + 'T12:00:00').getDay()];
export const nomeMes = (m: string) => `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
export const somaMes = (m: string, n: number) => {
  const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
export const somaDia = (k: string, n: number) => new Date(Date.parse(k + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const ultimoDia = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
export const mascaraHora = (t: string) => {
  const d = t.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? d.slice(0, d.length - 2) + ':' + d.slice(-2) : d;
};
export const horaValida = (t: string) => !t || /^([01]?\d|2[0-3]):[0-5]\d$/.test(t);
export const mascaraData = (t: string) => {
  const d = t.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
};
// data (dd/mm) de um instante gravado pelo servidor, no horário de Brasília (UTC-3, como hoje() do app)
export const diaDoInstante = (em: unknown) => {
  const t = typeof em === 'number' ? em : Date.parse(/^\d{4}-\d\d-\d\d$/.test(String(em)) ? em + 'T12:00:00Z' : /[zZ]|[+-]\d\d:?\d\d$/.test(String(em)) ? String(em).replace(' ', 'T') : String(em).replace(' ', 'T') + 'Z');
  return isNaN(t) ? '' : dbr(new Date(t - 3 * 3600e3).toISOString().slice(0, 10));
};
