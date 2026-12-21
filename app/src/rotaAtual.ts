// Rota em andamento do motorista (só neste aparelho). Lógica pura, sem React, testável em Node.
// Horário sempre de Brasília (UTC-3), a partir do instante já corrigido pelo relógio do servidor.
export type RotaAtual = { data: string; ini: string; fim?: string };
export const chaveRota = (id: string) => 'rota_' + id;
const br = (ms: number) => new Date(ms - 3 * 3600e3).toISOString();
export const horaBR = (ms: number) => br(ms).slice(11, 16);
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Texto guardado -> rota válida ou null (texto estragado nunca derruba o Início). */
export function lerRota(txt: string | null | undefined): RotaAtual | null {
  try {
    const o = JSON.parse(txt || 'null');
    if (!o || !/^\d{4}-\d{2}-\d{2}$/.test(o.data) || !HORA.test(o.ini)) return null;
    return { data: o.data, ini: o.ini, ...(HORA.test(o.fim) ? { fim: o.fim } : {}) };
  } catch { return null; }
}
export const iniciarRota = (ms: number): RotaAtual => ({ data: br(ms).slice(0, 10), ini: horaBR(ms) });
export const encerrarRota = (r: RotaAtual, ms: number): RotaAtual => ({ ...r, fim: horaBR(ms) });
/** Minutos cheios desde o início (nunca negativo). */
export const minutosDe = (r: RotaAtual, ms: number) => Math.max(0, Math.floor((ms - Date.parse(`${r.data}T${r.ini}:00-03:00`)) / 60000));
export const rotaLonga = (r: RotaAtual, ms: number) => !r.fim && minutosDe(r, ms) > 16 * 60;
export type EstadoRota = 'parada' | 'andamento' | 'encerrada';
export const estadoRota = (r: RotaAtual | null): EstadoRota => (!r ? 'parada' : r.fim ? 'encerrada' : 'andamento');
