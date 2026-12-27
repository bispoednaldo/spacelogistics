// Pendências do gestor: o que pede uma ação. Lógica pura (sem React), testável em Node.
import CALC from './calc';
import { dbr } from './format';
import type { PagamentoItem } from './calc';
import type { Pedido, Registro, Usuario } from './types';

export type Conferir = { mot: string; data: string; v: string; motivos: string[] };
export type Entrada = {
  registros: Registro[]; pedidos: Pedido[]; fechados: string[]; conferidos: { mot: string; data: string; v: string }[];
  usuarios: Usuario[]; pagar: PagamentoItem[]; desde: string; hoje: string;
};
export function montarPendencias(e: Entrada) {
  const pedidos = e.pedidos.filter((p) => p.status === 'aberto');
  const ok = new Set(e.conferidos.map((c) => `${c.mot}|${c.data}|${c.v}`));
  const ver = new Map(e.registros.map((r) => [`${r.mot}|${r.data}`, r.v]));
  // a conta usa todos os dias carregados (o habitual de cada motorista); a lista, só o que ainda dá para corrigir.
  // dia com envio na fila não tem versão do servidor: entra depois de enviado
  const conferir: Conferir[] = CALC.conferirDias(e.registros)
    .map((x) => ({ ...x, v: ver.get(`${x.mot}|${x.data}`) || '' }))
    .filter((x) => x.v && (!e.desde || x.data >= e.desde) && !e.fechados.includes(x.data.slice(0, 7)) && !ok.has(`${x.mot}|${x.data}|${x.v}`));
  const pagar = e.pagar; // só o que já chegou no dia de pagar, pela regra da empresa; calculado em store.tsx
  const semRegistro = e.usuarios.filter((u) => u.motorista && u.ativo).flatMap((u) => {
    const a = CALC.ausencia(e.registros.filter((r) => r.mot === u.id).map((r) => r.data), e.hoje);
    return a?.alerta ? [{ mot: u.id, dias: a.dias, ultimo: a.ultimo }] : [];
  });
  const nome = (id: string) => e.usuarios.find((u) => u.id === id)?.nome || 'Motorista';
  const titulos = [
    ...pedidos.map((p) => `${nome(p.mot)} · pedido de liberação de ${dbr(p.data)}`),
    ...conferir.map((c) => `${nome(c.mot)} · conferir ${dbr(c.data)}`),
    ...pagar.map((p) => `${nome(p.mot)} · ${p.nome}, ${CALC.nomePeriodo(p.ini, p.fim)}, ${p.atraso ? 'em atraso' : 'a pagar'}`),
    ...semRegistro.map((a) => `${nome(a.mot)} · sem registro há ${a.dias} dias`),
  ];
  return { pedidos, conferir, pagar, semRegistro, titulos, total: titulos.length };
}
export type Pendencias = ReturnType<typeof montarPendencias>;
