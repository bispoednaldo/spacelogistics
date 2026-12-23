import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import CALC from '../calc';
import { useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Card, Icone, MesEstado, T, s } from '../ui';
import { C, E as E_ } from '../theme';
import { brl, num, pct, somaDia, somaMes } from '../format';
import { fmtH, metaSucesso, plural, porEmpresa, porMotorista, quedaVolume, recorte, somar } from '../stats';
import { GanhoTaxa, PorDiaSemana, Quinzenas, Rentabilidade, Tendencia, UltimosMeses } from '../analises';
import { ComparaMesAnterior, DiasNaoTrabalhados, Destaque, DiasDestaque, Indicadores, Insucessos, Ranking, corSucesso, porParada, projecao, parados, useVariacoes } from '../secoes';
import { AvisosEnvio } from '../avisosEnvio';
import { CartaoPendencias } from './Pendencias';
import { CartaoAlertas } from './Alertas';
import InicioMotorista from './InicioMotorista';

// mês do resumo: fica no cabeçalho (gestor), como na web
export default function Inicio(p: { mes?: string; onMes?: (m: string) => void }) {
  return useApp().gestor ? <InicioGestor {...p} /> : <InicioMotorista />;
}
function InicioGestor({ mes: m, onMes }: { mes?: string; onMes?: (m: string) => void }) {
  const app = useApp(), nav = useNav(), hoje = app.hoje();
  const mes = m || hoje.slice(0, 7);
  const [emp, setEmp] = useState('');
  const [todos, setTodos] = useState(false);
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);

  const E = app.empresas;
  const sel = E.some((e) => e.id === emp) ? emp : '';
  const em = E.find((e) => e.id === sel);
  const rec = recorte(app.registros, sel);
  const L = rec.filter((r) => r.data.startsWith(mes));
  const x = somar(L);
  const metaSuc = em ? em.metaSuc : metaSucesso(L, E);
  // no Geral, a meta de ganho é a soma das metas das empresas
  const metaGanho = em ? em.metaGanho : E.reduce((a, e) => a + (+e.metaGanho || 0), 0);
  const vr = useVariacoes(L, rec, mes);

  type Aviso = { t: string; ir?: () => void; dica?: string; vol?: boolean };
  const avisos: Aviso[] = [];
  const ficha = (id: string) => () => nav.ir({ tela: 'motorista', mot: id, data: mes });
  if (!sel) {
    porMotorista(L, app.nome).forEach((mo) => {
      const alvo = metaSucesso(L.filter((r) => r.mot === mo.id), E);
      if (mo.ent + mo.fal >= 30 && alvo && mo.suc * 100 < alvo) avisos.push({ t: `${mo.nome}: taxa ${pct(mo.suc)} (meta ${num(alvo, 2)}%)`, ir: ficha(mo.id) });
    });
    // três últimos dias com registro, todos abaixo da meta, e o terceiro a no máximo 14 dias de hoje (como na web)
    const ids3 = [...new Set(app.registros.filter((r) => r.dia.ent + r.dia.fal > 0).map((r) => r.mot))];
    ids3.forEach((id) => {
      const alvo = metaSucesso(app.registros.filter((r) => r.mot === id && r.data.startsWith(mes)), E) || metaSucesso(app.registros.filter((r) => r.mot === id), E);
      const ult = app.registros.filter((r) => r.mot === id && r.dia.ent + r.dia.fal > 0).slice(0, 3);
      if (!alvo || ult.length < 3 || ult[2].data < somaDia(hoje, -14)) return;
      if (ult.every((r) => (r.dia.ent / (r.dia.ent + r.dia.fal)) * 100 < alvo)) avisos.push({ t: `${app.nome(id)}: taxa abaixo da meta há 3 dias seguidos`, ir: ficha(id) });
    });
    if (mes === hoje.slice(0, 7) && +hoje.slice(8) >= 8) porEmpresa(L, E).forEach((o) => {
      const p = CALC.projetarMes(recorte(app.registros, o.id).map((r) => ({ mot: r.mot, data: r.data, ganho: +r.dia.gan || 0 })), hoje, parados(app.boot!.usuarios));
      if (o.e.metaGanho > 0 && o.ger > 0 && p != null && p < o.e.metaGanho * 0.9) avisos.push({ t: `${o.nome}: projeção de ${brl(p)} para a meta de ${brl(o.e.metaGanho)}`, ir: () => nav.ir({ tela: 'empresas', id: o.id, data: mes }) });
    });
    // queda de volume: pacotes entregues por dia trabalhado, últimos 7 dias contra os 28 anteriores (só no mês atual)
    if (mes === hoje.slice(0, 7)) {
      const dica = 'Média de pacotes entregues por dia trabalhado nos últimos 7 dias, comparada aos 28 dias anteriores. Abre os detalhes.';
      const aviso = (nome: string, q: { queda: number } | null, ir: () => void) => { if (q) avisos.push({ t: `Volume em queda: ${nome} −${Math.round(q.queda * 100)}% nos últimos 7 dias`, ir, dica, vol: true }); };
      [...new Set(app.registros.map((r) => r.mot))].forEach((id) => aviso(app.nome(id), quedaVolume(app.registros.filter((r) => r.mot === id), hoje), ficha(id)));
      E.forEach((e) => aviso(e.nome, quedaVolume(recorte(app.registros, e.id), hoje), () => nav.ir({ tela: 'empresas', id: e.id, data: mes })));
    }
    const vence = app.boot!.fechamento.liberacoes.filter((l) => { const t = +new Date(l.expira.replace(' ', 'T') + 'Z') - Date.now(); return t > 0 && t < 864e5; }).length;
    if (vence) avisos.push({ t: vence === 1 ? '1 liberação de edição vence em menos de 24 h' : `${vence} liberações de edição vencem em menos de 24 h`, ir: () => nav.ir({ tela: 'config', id: 'fech' }) });
  }
  const maisDeUmaEmpresa = porEmpresa(L, E).length > 1;

  const pronto = app.mesEstado(mes).estado === 'ok';
  const chip = (id: string, nome: string) => (
    <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === sel }} onPress={() => setEmp(id)}
      style={[s.chip, { paddingVertical: 8 }, id === sel && { backgroundColor: C.btn, borderColor: C.btn }]}>
      <T v="b" cor={id === sel ? C.white : C.tx} style={{ fontSize: 14 }}>{nome}</T>
    </Pressable>
  );
  return (
    <>
      <AvisosEnvio />
      <CartaoPendencias />
      {!E.length ? (
        <Card>
          <T v="h2">Comece por aqui</T>
          <T v="mut">Nenhuma empresa cadastrada ainda. Cadastre as empresas e depois os usuários (motoristas) para começar a lançar registros.</T>
          <Botao titulo="Cadastro de empresas" onPress={() => nav.ir({ tela: 'empresa' })} />
          <Botao tipo="sec" titulo="Cadastro de usuários" onPress={() => nav.ir({ tela: 'usuario' })} />
        </Card>
      ) : null}
      {E.length > 1 ? (
        // todas as empresas, com rolagem para o lado quando não cabem
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Filtrar por empresa" contentContainerStyle={{ gap: E_.s2, paddingRight: E_.s4 }}>
          {chip('', 'Geral')}
          {E.map((e) => chip(e.id, e.nome))}
        </ScrollView>
      ) : null}
      {!pronto ? <MesEstado mes={mes} /> : <>

      {!sel && mes === hoje.slice(0, 7) ? <CartaoAlertas /> : avisos.length ? (
        <Card style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="b">Precisa de atenção · {avisos.length}</T>
          {(todos ? avisos : avisos.slice(0, 2)).map((a) => a.ir ? (
            <Pressable key={a.t} accessibilityRole="button" accessibilityHint={a.dica || 'Abre os detalhes'} onPress={a.ir} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: E_.s2 }}>
              <T cor={C.act} style={{ flex: 1 }}>{a.t}</T><Icone n="avancar" size={14} cor={C.act} />
            </Pressable>
          ) : <T key={a.t}>{a.t}</T>)}
          {(todos ? avisos : avisos.slice(0, 2)).some((a) => a.vol) ? <T v="mut">Volume: média de pacotes entregues por dia trabalhado, nos últimos 7 dias contra os 28 dias anteriores (queda de 25% ou mais, com pelo menos 3 dias trabalhados em cada período).</T> : null}
          {avisos.length > 2 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: todos }} onPress={() => setTodos(!todos)} style={{ minHeight: 44, justifyContent: 'center' }}><T v="b" cor={C.act}>{todos ? 'Ver menos' : 'Ver todos'}</T></Pressable> : null}
        </Card>
      ) : null}

        <Destaque rotulo={em ? `Ganho bruto · ${em.nome}` : 'Ganho no mês'} mes={mes} atual={x} anteriores={rec} meta={metaGanho} extra={`${plural(x.dias, 'dia', 'dias')} · ${plural(x.rotas, 'rota', 'rotas')}`}>
          <T v="mut" cor={C.onDark}>{projecao(rec, hoje, mes, metaGanho, parados(app.boot!.usuarios))}</T>
          {em && x.bon ? <T v="mut" cor={C.onDark}>bônus {brl(x.bon)}</T> : null}
        </Destaque>

        <Indicadores itens={[
          { l: 'Pacotes entregues', v: num(x.ent), s: plural(x.fal, 'insucesso', 'insucessos'), d: vr.ent },
          { l: 'Taxa de sucesso', v: pct(x.suc), cor: corSucesso(x.suc, metaSuc), d: vr.suc },
          ...(em ? [
            { l: 'Ganho por pacote', v: isNaN(x.ppp) ? '—' : brl(x.ppp), s: 'bruto', d: vr.ppp },
            { l: 'Pacotes por hora', v: isNaN(x.pph) ? '—' : num(x.pph), s: `${fmtH(x.hr)} trabalhadas`, d: vr.pph },
          ] : [
            { l: 'Ganho por hora', v: isNaN(x.rh) ? '—' : brl(x.rh), s: `${isNaN(x.pph) ? '—' : num(x.pph)} pacotes/h`, d: vr.rh },
            { l: 'Ganho por parada', v: isNaN(x.rpar) ? '—' : brl(x.rpar), s: porParada(x) },
          ]),
        ]} />

        <DiasDestaque L={L} meta={metaSuc} />
        <GanhoTaxa L={L} mes={mes} meta={metaSuc} />
        <PorDiaSemana L={L} meta={metaSuc} />
        <Quinzenas L={L} meta={metaSuc} />
        <UltimosMeses emp={sel || undefined} meta={metaSuc} />
        {!sel ? <Rentabilidade L={L} /> : null}
        <Insucessos L={L} meta={metaSuc} />
        <ComparaMesAnterior L={L} anteriores={rec} mes={mes} />
        <Ranking L={L} onNome={(id) => nav.ir({ tela: 'motorista', mot: id, data: mes })} />
        {!sel && maisDeUmaEmpresa ? <Ranking L={L} tipo="emp" /> : null}
        {!sel ? <DiasNaoTrabalhados L={L} mes={mes} equipe /> : null}
        {!sel ? <Tendencia mes={mes} /> : null}
      </>}
    </>
  );
}
