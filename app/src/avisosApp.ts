// Liga as notificações ao app aberto: renova o registro do aparelho, reagenda o lembrete e leva à tela do toque
import { useEffect, useState, useSyncExternalStore } from 'react';
import { confirmar, useApp } from './store';
import { sujo } from './lembrar';
import { datasLembrete, type Lembrete } from './lembreteLogica';
import { agendarLembretes, assinarToque, cancelarLembretes, gravarPrefLembrete, lerPrefLembrete, renovarAvisos } from './notificacoes';
import type { Rota } from './nav';

// a escolha do lembrete é lida pelo cartão (Conta) e por quem agenda
let pref: { u: string; l: Lembrete } | null = null;
const ouv = new Set<() => void>();
const definir = (u: string, l: Lembrete) => { pref = { u, l }; ouv.forEach((f) => f()); };
export const salvarLembrete = async (u: string, l: Lembrete) => { definir(u, l); await gravarPrefLembrete(u, l); };
export function useLembrete(u: string): Lembrete | null {
  const p = useSyncExternalStore((f) => { ouv.add(f); return () => { ouv.delete(f); }; }, () => pref);
  useEffect(() => { if (u && pref?.u !== u) lerPrefLembrete(u).then((l) => definir(u, l)); }, [u]);
  return p && p.u === u ? p.l : null;
}

export function useAvisos(abrir: (r: Rota) => void) {
  const app = useApp(), pronto = app.fase === 'pronto', eu = app.eu, u = pronto ? eu?.id || '' : '';
  const l = useLembrete(u), hoje = app.hoje();
  const [ir, setIr] = useState('');
  useEffect(() => assinarToque(setIr), []);
  useEffect(() => { if (u && !app.offline) renovarAvisos(u); }, [u, app.offline]);
  // reagenda ao abrir, ao lançar ou excluir, quando o dia vira e ao mudar o horário
  useEffect(() => {
    if (!u || !l) return;
    if (!l.on || !eu.motorista) { cancelarLembretes(); return; }
    agendarLembretes(datasLembrete([...new Set(app.registros.filter((r) => r.mot === u).map((r) => r.data))], hoje, l.hora, Date.now()));
  }, [u, l, app.registros, hoje]);
  useEffect(() => {
    if (!ir || !pronto) return;
    if (sujo.v) { setIr(''); confirmar('Descartar o que você digitou?', 'As alterações desta tela não foram salvas.', () => { sujo.v = false; setIr(ir); }); return; }
    // quem é gestor e motorista: passa antes para o modo do aviso (este efeito roda de novo quando o modo muda)
    if ((ir === 'pendencias' || ir === 'alertas') && eu.gestor && !app.gestor) { app.trocarModo(false); return; }
    if ((ir === 'lancar' || ir === 'dias' || ir === 'recado') && eu.motorista && app.gestor) { app.trocarModo(true); return; }
    setIr('');
    if (ir === 'recado' || ir === 'pendencias') app.carregar(); // a novidade que gerou o aviso ainda não está neste aparelho
    abrir(ir === 'lancar' ? { tela: 'registro', data: hoje } : ir === 'alertas' || ir === 'recado' ? { tela: 'alertas' } : ir === 'dias' ? { tela: 'dias' } : ir === 'pendencias' && app.gestor ? { tela: 'pendencias' } : { tela: 'inicio' });
  }, [ir, pronto, app.gestor]);
}
