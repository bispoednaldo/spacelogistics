// "Meu desempenho" (motorista): tudo o que não é do dia a dia saiu do Início e fica aqui, por mês
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useApp } from '../store';
import { useLembrado } from '../lembrar';
import { Card, MesEstado, SeletorMes, T } from '../ui';
import { C } from '../theme';
import { brl, num, pct, somaMes } from '../format';
import { fmtH, metaSucesso, plural, somar } from '../stats';
import { Quinzenas, UltimosMeses } from '../analises';
import { Calendario, ComparaMesAnterior, ContribuicaoEmpresas, Destaque, DespesasMes, Insucessos, corSucesso, horasPorDia, porParada, useVariacoes, Variacao } from '../secoes';

export default function MeuDesempenho() {
  const app = useApp(), hoje = app.hoje(), E = app.empresas, rec = app.registros, meta = app.meta?.mes || 0;
  const [mes, setMes] = useLembrado('meu.mes', hoje.slice(0, 7));
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  const L = rec.filter((r) => r.data.startsWith(mes)), x = somar(L), metaSuc = metaSucesso(L, E);
  const vr = useVariacoes(L, rec, mes);
  return (
    <>
      <T v="h1">Meu desempenho</T>
      <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />
      {app.mesEstado(mes).estado !== 'ok' ? <MesEstado mes={mes} /> : <>
        <Destaque rotulo="Líquido no mês" mes={mes} atual={x} anteriores={rec} campo="liq" anel={meta > 0 ? x.liq / meta : undefined} />
        <Card>
          {([['Pacotes entregues', plural(x.fal, 'insucesso', 'insucessos'), num(x.ent), vr.ent],
            ['Taxa de sucesso', '', pct(x.suc), vr.suc],
            ['Líquido por hora', `${isNaN(x.pph) ? '—' : num(x.pph)} pacotes/h`, isNaN(x.rh) ? '—' : brl(x.rh), vr.rh],
            ['Líquido por parada', porParada(x), isNaN(x.rpar) ? '—' : brl(x.rpar), null],
            ['Horas trabalhadas', `${horasPorDia(x)} por dia`, fmtH(x.hr), null]] as const).map(([l, sub, v, d], i) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? 8 : 0 }}>
              <View style={{ flex: 1 }}><T v="b">{l}</T>{sub ? <T v="mut">{sub}</T> : null}</View>
              <View style={{ alignItems: 'flex-end' }}>
                <T v="h2" cor={l === 'Taxa de sucesso' ? corSucesso(x.suc, metaSuc) : undefined}>{v}</T>
                {d ? <Variacao d={d} /> : null}
              </View>
            </View>
          ))}
        </Card>

        <Insucessos L={L} meta={metaSuc} />
        <Calendario L={L} mes={mes} meta={metaSuc} naoTrab />
        <Quinzenas L={L} meta={metaSuc} mes={mes} mot={app.eu.id} liquido />
        <UltimosMeses mot={app.eu.id} liquido meta={metaSuc} />
        <ComparaMesAnterior L={L} anteriores={rec} mes={mes} campo="liq" semDias />
        {E.length > 1 || E.some((e) => e.metaGanho || e.metaSuc) ? <ContribuicaoEmpresas L={L} liq={x.liq} texto="da receita líquida" /> : null}
        <DespesasMes L={L} />
      </>}
    </>
  );
}
