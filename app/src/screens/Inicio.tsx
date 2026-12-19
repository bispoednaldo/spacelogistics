import React, { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CALC from '../calc';
import { confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Card, Chips, Folha, Icone, SeletorMes, T, s } from '../ui';
import { C } from '../theme';
import { brl, dbr, num, pct, somaMes } from '../format';
import { fmtH, metaSucesso, plural, porEmpresa, porMotorista, recorte, somar } from '../stats';
import { GanhoTaxa, PorDiaSemana, Quinzenas, Rentabilidade, Tendencia } from '../analises';
import { Calendario, ComparaMesAnterior, ContribuicaoEmpresas, DiasNaoTrabalhados, Destaque, DestaquesMes, DespesasMes, Indicadores, Insucessos, Ranking, corSucesso, horasPorDia, porParada, projecao } from '../secoes';
import type { Registro } from '../types';

const resumo = (metodo: string, d: any) => metodo === 'DELETE' ? 'excluir o dia'
  : d ? `${num(d.ent)} entregues · ${num(+d.fal || 0)} insucessos · ${brl(+d.gan || 0)}` : 'sem registro';

// mês do resumo: fica no cabeçalho (gestor), como na web
export default function Inicio({ mes: m, onMes }: { mes?: string; onMes?: (m: string) => void }) {
  const app = useApp(), nav = useNav(), hoje = app.hoje(), G = app.gestor;
  const [meu, setMeu] = useState(hoje.slice(0, 7));
  const mes = G ? m || hoje.slice(0, 7) : meu;
  const [emp, setEmp] = useState('');
  const [meta, setMeta] = useState(0);
  const [atalhos, setAtalhos] = useState<string[] | null>(null);
  const [editando, setEditando] = useState(false);
  const [todos, setTodos] = useState(false);
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  useEffect(() => {
    AsyncStorage.getItem('meta_' + app.eu.id).then((t) => t && setMeta(+JSON.parse(t).mes || 0));
    AsyncStorage.getItem('atalhos_' + app.eu.id).then((t) => t && setAtalhos(JSON.parse(t)));
  }, []);

  const E = app.empresas;
  const ids = (atalhos ? E.filter((e) => atalhos.includes(e.id)) : E).slice(0, 5).map((e) => e.id);
  const sel = G && ids.includes(emp) ? emp : '';
  const em = E.find((e) => e.id === sel);
  const rec = recorte(app.registros, sel);
  const L = rec.filter((r) => r.data.startsWith(mes));
  const x = somar(L);
  const metaSuc = em ? em.metaSuc : metaSucesso(L, E);

  const avisos: string[] = [];
  if (G && !sel) {
    porMotorista(L, app.nome).forEach((mo) => {
      const alvo = metaSucesso(L.filter((r) => r.mot === mo.id), E);
      if (mo.ent + mo.fal >= 30 && alvo && mo.suc * 100 < alvo) avisos.push(`${mo.nome}: taxa ${pct(mo.suc)} (meta ${num(alvo, 2)}%)`);
      // três últimos dias com registro, todos abaixo da meta
      const ult = app.registros.filter((r) => r.mot === mo.id && r.dia.ent + r.dia.fal > 0).slice(0, 3);
      if (alvo && ult.length === 3 && ult.every((r) => (r.dia.ent / (r.dia.ent + r.dia.fal)) * 100 < alvo)) avisos.push(`${mo.nome}: taxa abaixo da meta há 3 dias seguidos`);
    });
    app.boot!.usuarios.filter((u) => u.motorista && u.ativo).forEach((u) => {
      const au = CALC.ausencia(app.registros.filter((r) => r.mot === u.id).map((r) => r.data), hoje);
      if (au?.alerta) avisos.push(`${u.nome}: sem registro há ${au.dias} dias`);
    });
    if (mes === hoje.slice(0, 7) && +hoje.slice(8) >= 8) porEmpresa(L, E).forEach((o) => {
      const p = CALC.projetarMes(recorte(app.registros, o.id).map((r) => ({ mot: r.mot, data: r.data, ganho: +r.dia.gan || 0 })), hoje);
      if (o.e.metaGanho > 0 && o.ger > 0 && p != null && p < o.e.metaGanho * 0.9) avisos.push(`${o.nome}: projeção de ${brl(p)} para a meta de ${brl(o.e.metaGanho)}`);
    });
    const vence = app.boot!.fechamento.liberacoes.filter((l) => { const t = +new Date(l.expira.replace(' ', 'T') + 'Z') - Date.now(); return t > 0 && t < 864e5; }).length;
    if (vence) avisos.push(vence === 1 ? '1 liberação de edição vence em menos de 24 h' : `${vence} liberações de edição vencem em menos de 24 h`);
  }
  const abertos = G && !sel ? app.boot!.pedidos.filter((p) => p.status === 'aberto') : [];
  const doHoje = app.registros.filter((r) => r.data === hoje);
  const hj = somar(doHoje);
  const motGer = porEmpresa(L, E).length > 1;

  return (
    <>
      {app.recus.map((r) => (
        <Card key={r.id} style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="h2">Envio não aceito{r.data ? ` · ${dbr(r.data)}` : ''}{G && r.mot ? ` · ${app.nome(r.mot)}` : ''}</T>
          <T>{r.msg}</T>
          <T v="mut">Seu: {resumo(r.method, r.body)}</T>
          {r.erro === 'conflito' ? <T v="mut">No servidor: {resumo('PUT', r.servidor)}</T> : null}
          {(r.erro === 'mes_fechado' || r.erro === 'retroativo') && r.data ? <Botao tipo="sec" titulo="Pedir liberação" onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} /> : null}
          <Botao titulo={r.erro === 'conflito' ? 'Usar o meu' : 'Tentar de novo'} onPress={() => app.resolver(r.id, true)} />
          <Botao tipo="sec" titulo={r.erro === 'conflito' ? 'Manter o do servidor' : 'Descartar'}
            onPress={() => confirmar('Descartar o seu envio?', 'O que você digitou será apagado deste aparelho.', () => app.resolver(r.id, false))} />
        </Card>
      ))}
      {G && E.length > 1 ? (
        <View style={s.row}>
          <Chips opcoes={[['', 'Geral'], ...E.filter((e) => ids.includes(e.id)).map((e) => [e.id, e.nome] as [string, string])]} valor={sel} onChange={setEmp} />
          <Pressable accessibilityRole="button" accessibilityLabel="Escolher as empresas do acesso rápido" onPress={() => setEditando(true)} style={[s.chip, { width: 44, paddingHorizontal: 0, alignItems: 'center' }]}>
            <Icone n="ajustes" size={18} />
          </Pressable>
        </View>
      ) : null}
      <Folha aberta={editando} fechar={() => setEditando(false)} titulo="Acesso rápido">
        <T v="mut">{ids.length} de 5 empresas escolhidas.</T>
        {E.map((e) => (
          <View key={e.id} style={[s.linha, { justifyContent: 'space-between' }]}><T style={{ flex: 1 }}>{e.nome}</T>
            <Switch accessibilityLabel={e.nome} trackColor={{ false: C.ctl, true: C.btn }} thumbColor={C.white} value={ids.includes(e.id)} disabled={!ids.includes(e.id) && ids.length >= 5} onValueChange={(on) => {
              const n = on ? [...ids, e.id] : ids.filter((i) => i !== e.id);
              setAtalhos(n); AsyncStorage.setItem('atalhos_' + app.eu.id, JSON.stringify(n));
            }} />
          </View>
        ))}
      </Folha>
      {!G ? <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMeu} /> : null}

      {avisos.length || abertos.length ? (
        <Card style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="b">Precisa de atenção · {avisos.length + (abertos.length ? 1 : 0)}</T>
          {abertos.length ? <Botao tipo="sec" titulo={`${plural(abertos.length, 'pedido', 'pedidos')} de liberação · Ver`} onPress={() => nav.ir({ tela: 'config', id: 'fech' })} /> : null}
          {(todos ? avisos : avisos.slice(0, 2)).map((a) => <T key={a}>{a}</T>)}
          {avisos.length > 2 ? <Pressable accessibilityRole="button" onPress={() => setTodos(!todos)} style={{ minHeight: 44, justifyContent: 'center' }}><T v="b" cor={C.act}>{todos ? 'Ver menos' : 'Ver todos'}</T></Pressable> : null}
        </Card>
      ) : null}

      {G ? (
        <Destaque rotulo={em ? `Ganho bruto · ${em.nome}` : 'Ganho no mês'} mes={mes} atual={x} anteriores={rec} extra={`${plural(x.dias, 'dia', 'dias')} · ${plural(x.rotas, 'rota', 'rotas')}`}>
          <T v="mut" cor={C.onDark}>{projecao(rec, hoje, mes, em?.metaGanho)}</T>
          {em && x.bon ? <T v="mut" cor={C.onDark}>bônus {brl(x.bon)}</T> : null}
        </Destaque>
      ) : (
        <>
          <Destaque rotulo="Líquido no mês" mes={mes} atual={x} anteriores={rec} campo="liq" anel={meta > 0 ? x.liq / meta : undefined} />
          {mes === hoje.slice(0, 7) ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T v="b">{doHoje.length ? `Hoje: ${plural(hj.ent, 'pacote', 'pacotes')} · ${brl(hj.liq)} líquidos` : 'Hoje ainda sem registro'}</T>
                <T v="mut">{doHoje.length ? 'Toque para conferir ou ajustar.' : 'Lance os pacotes ao fim da rota.'}</T>
              </View>
              <Botao tipo="acao" titulo={doHoje.length ? 'Abrir' : 'Registrar'} onPress={() => nav.ir({ tela: 'registro', data: doHoje[0]?.data, mot: doHoje[0]?.mot })} />
            </Card>
          ) : null}
        </>
      )}

      {G ? (
        <Indicadores itens={[
          { l: 'Pacotes entregues', v: num(x.ent), s: plural(x.fal, 'insucesso', 'insucessos') },
          { l: 'Taxa de sucesso', v: pct(x.suc), cor: corSucesso(x.suc, metaSuc) },
          ...(em ? [
            { l: 'Ganho por pacote', v: isNaN(x.ppp) ? '—' : brl(x.ppp), s: 'bruto' },
            { l: 'Pacotes por hora', v: isNaN(x.pph) ? '—' : num(x.pph), s: `${fmtH(x.hr)} trabalhadas` },
          ] : [
            { l: 'Ganho por hora', v: isNaN(x.rh) ? '—' : brl(x.rh), s: `${isNaN(x.pph) ? '—' : num(x.pph)} pacotes/h` },
            { l: 'Ganho por parada', v: isNaN(x.rpar) ? '—' : brl(x.rpar), s: porParada(x) },
          ]),
        ]} />
      ) : (
        <Card>
          {([['Pacotes entregues', plural(x.fal, 'insucesso', 'insucessos'), num(x.ent)],
            ['Taxa de sucesso', '', pct(x.suc)],
            ['Líquido por hora', `${isNaN(x.pph) ? '—' : num(x.pph)} pacotes/h`, isNaN(x.rh) ? '—' : brl(x.rh)],
            ['Líquido por parada', porParada(x), isNaN(x.rpar) ? '—' : brl(x.rpar)],
            ['Horas trabalhadas', `${horasPorDia(x)} por dia`, fmtH(x.hr)]] as const).map(([l, sub, v], i) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? 8 : 0 }}>
              <View style={{ flex: 1 }}><T v="b">{l}</T>{sub ? <T v="mut">{sub}</T> : null}</View>
              <T v="h2" cor={l === 'Taxa de sucesso' ? corSucesso(x.suc, metaSuc) : undefined}>{v}</T>
            </View>
          ))}
        </Card>
      )}

      {G ? <>
        <DestaquesMes L={L} />
        <GanhoTaxa L={L} mes={mes} meta={metaSuc} />
        <PorDiaSemana L={L} meta={metaSuc} />
        <Quinzenas L={L} />
        {!sel ? <Rentabilidade L={L} /> : null}
      </> : null}
      <Insucessos L={L} meta={metaSuc} />
      {G ? <>
        <ComparaMesAnterior L={L} anteriores={rec} mes={mes} />
        <Ranking L={L} onNome={(id) => nav.ir({ tela: 'motorista', mot: id, data: mes })} />
        {!sel && motGer ? <Ranking L={L} tipo="emp" /> : null}
        {!sel ? <DiasNaoTrabalhados L={L} mes={mes} equipe /> : null}
        {!sel ? <Tendencia mes={mes} /> : null}
      </> : <>
        <Calendario L={L} mes={mes} meta={metaSuc} />
        <ComparaMesAnterior L={L} anteriores={rec} mes={mes} campo="liq" />
        <DiasNaoTrabalhados L={L} mes={mes} />
        {E.length > 1 || E.some((e) => e.metaGanho || e.metaSuc) ? <ContribuicaoEmpresas L={L} liq={x.liq} texto="da receita líquida" /> : null}
        <DespesasMes L={L} />
      </>}
    </>
  );
}
