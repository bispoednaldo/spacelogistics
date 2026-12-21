// Lembrete "Lançar o dia": em que datas avisar. Lógica pura (sem React), testável em Node.
import CALC from './calc';
import { somaDia } from './format';

export type Lembrete = { on: boolean; hora: string };
export const HORAS = ['18:00', '19:00', '20:00', '21:00', '22:00'];
export const LEMBRETE_PADRAO: Lembrete = { on: false, hora: '20:00' };
export const lerLembrete = (t: string | null): Lembrete => {
  try { const j = JSON.parse(t || ''); return { on: j?.on === true, hora: HORAS.includes(j?.hora) ? j.hora : LEMBRETE_PADRAO.hora }; } catch { return LEMBRETE_PADRAO; }
};
const DIAS = 14;
// datas: dias já lançados, incluindo os que esperam envio. Horário de Brasília, como o "hoje" do app
export function datasLembrete(datas: string[], hoje: string, hora: string, agora: number): { data: string; em: number }[] {
  const habituais = CALC.diasHabituais(datas, hoje), dias = habituais.length ? habituais : [1, 2, 3, 4, 5, 6], ja = new Set(datas);
  return Array.from({ length: DIAS }, (_, i) => somaDia(hoje, i))
    .filter((k) => dias.includes(new Date(k + 'T12:00:00Z').getUTCDay()) && !ja.has(k))
    .map((data) => ({ data, em: Date.parse(`${data}T${hora}:00-03:00`) }))
    .filter((x) => x.em > agora + 60e3);
}
