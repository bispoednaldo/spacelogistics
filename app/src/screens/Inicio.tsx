import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CALC from '../calc';
import { confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Barra, Botao, Card, Chips, Kpi, Linha, SeletorMes, T } from '../ui';
import { C } from '../theme';
import { brl, dbr, num, pct, semana, somaMes, ultimoDia } from '../format';
import { daEmpresa, porEmpresa, porMotorista, somar } from '../stats';
import type { Registro } from '../types';

const resumo = (metodo: string, d: any) => metodo === 'DELETE' ? 'excluir o dia'
  : d ? `${num(d.ent)} entregues · ${num(+d.fal || 0)} insucessos · ${brl(+d.gan || 0)}` : 'sem registro';

export default function Inicio() {
  const app = useApp(), nav = useNav(), hoje = app.hoje();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [emp, setEmp] = useState('');
  const [meta, setMeta] = useState({ mes: 0 });
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  useEffect(() => { AsyncStorage.getItem('meta_' + app.eu.id).then((t) => t && setMeta(JSON.parse(t))); }, []);

  const recorte = (L: Registro[]) => !emp ? L : L.flatMap((r) => { const d = daEmpresa(r.dia, emp); return d ? [{ ...r, dia: d }] : []; });
  const lista = recorte(app.registros.filter((r) => r.data.startsWith(mes)));
  const s = somar(lista);
  // comparativo com o mesmo período do mês anterior
  const ant = somaMes(mes, -1), lim = ant + '-' + String(Math.min(mes === hoje.slice(0, 7) ? +hoje.slice(8) : 31, ultimoDia(ant))).padStart(2, '0');
  const sa = somar(recorte(app.registros.filter((r) => r.data.startsWith(ant) && r.data <= lim)));
  const G = app.gestor, valor = G || emp ? s.ger : s.liq, base = G || emp ? sa.ger : sa.liq;
  const dif = base > 0 ? (valor - base) / base : NaN;
  const E = app.empresas;
  const metaGanho = G ? (emp ? E.find((e) => e.id === emp)?.metaGanho || 0 : E.reduce((a, e) => a + e.metaGanho, 0)) : meta.mes;

  const avisos: string[] = [];
  if (G) {
    porMotorista(lista, app.nome).forEach((m) => {
      const metas = porEmpresa(lista.filter((r) => r.mot === m.id), E).filter((x) => x.e.metaSuc > 0);
      const w = metas.reduce((a, x) => a + x.ent + x.fal, 0);
      const alvo = w ? metas.reduce((a, x) => a + x.e.metaSuc * (x.ent + x.fal), 0) / w : 0;
      if (m.ent + m.fal >= 30 && alvo && m.suc * 100 < alvo) avisos.push(`${m.nome}: taxa ${pct(m.suc)} (meta ${num(alvo, 2)}%)`);
    });
    app.boot!.usuarios.filter((u) => u.motorista && u.ativo).forEach((u) => {
      const au = CALC.ausencia(app.registros.filter((r) => r.mot === u.id).map((r) => r.data), hoje);
      if (au?.alerta) avisos.push(`${u.nome}: sem registro há ${au.dias} dias`);
    });
  }
  const abertos = app.boot!.pedidos.filter((p) => p.status === 'aberto');
  const doHoje = app.registros.filter((r) => r.data === hoje);
  const semanas = [0, 1, 2, 3, 4].map((i) => {
    const L = lista.filter((r) => Math.min(4, Math.floor((+r.data.slice(8) - 1) / 7)) === i), x = somar(L);
    return { i, v: G || emp ? x.ger : x.liq };
  });
  const mx = Math.max(1, ...semanas.map((x) => x.v));
  const projecao = mes === hoje.slice(0, 7) ? CALC.projetarMes(recorte(app.registros).map((r) => ({ mot: r.mot, data: r.data, ganho: r.dia.gan })), hoje) : null;
  // insucessos: o pior dia do mês e quantos dias atingiram a meta
  const comPacotes = lista.filter((r) => r.dia.ent + r.dia.fal > 0);
  const pior = comPacotes.reduce<Registro | null>((a, r) => (!a || r.dia.fal / (r.dia.ent + r.dia.fal) > a.dia.fal / (a.dia.ent + a.dia.fal) ? r : a), null);
  const pesos = porEmpresa(lista, E).filter((x) => x.e.metaSuc > 0);
  const peso = pesos.reduce((a, x) => a + x.ent + x.fal, 0);
  const alvoSuc = peso ? pesos.reduce((a, x) => a + x.e.metaSuc * (x.ent + x.fal), 0) / peso : 0;
  const naMeta = alvoSuc ? comPacotes.filter((r) => (r.dia.ent / (r.dia.ent + r.dia.fal)) * 100 >= alvoSuc).length : 0;
  const corSuc = (suc: number, m: number) => (!m || !isFinite(suc) ? undefined : suc * 100 >= m ? C.okText : C.errText);

  return (
    <>
      <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />
      {app.recus.map((x) => (
        <Card key={x.id} style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="h2">Envio não aceito{x.data ? ` · ${dbr(x.data)}` : ''}{app.gestor && x.mot ? ` · ${app.nome(x.mot)}` : ''}</T>
          <T>{x.msg}</T>
          <T v="mut">Seu: {resumo(x.method, x.body)}</T>
          {x.erro === 'conflito' ? <T v="mut">No servidor: {resumo('PUT', x.servidor)}</T> : null}
          <Botao titulo={x.erro === 'conflito' ? 'Usar o meu' : 'Tentar de novo'} onPress={() => app.resolver(x.id, true)} />
          <Botao tipo="sec" titulo={x.erro === 'conflito' ? 'Manter o do servidor' : 'Descartar'}
            onPress={() => confirmar('Descartar o seu envio?', 'O que você digitou será apagado deste aparelho.', () => app.resolver(x.id, false))} />
        </Card>
      ))}
      {E.length > 1 ? <Chips opcoes={[['', 'Geral'], ...E.slice(0, 5).map((e) => [e.id, e.nome] as [string, string])]} valor={emp} onChange={setEmp} /> : null}
      <Card escuro>
        <T v="mut" cor={C.onDark}>{G || emp ? 'Ganho bruto no mês' : 'Líquido no mês'}</T>
        <T v="big" cor={C.white}>{brl(valor)}</T>
        {isFinite(dif) ? <T v="b" cor={dif >= 0 ? C.cyan : C.orange}>{dif >= 0 ? '↑ +' : '↓ −'}{num(Math.abs(dif) * 100, 2)}% vs mesmo período anterior</T>
          : <T v="mut" cor={C.onDark}>Sem registros no período anterior para comparar.</T>}
        {!G && !emp ? <T v="mut" cor={C.onDark}>Bruto {brl(s.ger)} − despesas {brl(s.dep)}</T> : null}
        {metaGanho > 0 ? <>
          <Barra valor={valor / metaGanho} cor={C.orange} fundo="#ffffff33" />
          <T v="mut" cor={C.onDark}>{pct(valor / metaGanho)} da meta de {brl(metaGanho)}</T>
        </> : null}
        {projecao != null ? <T v="mut" cor={C.onDark}>Projeção bruta do mês: {brl(projecao)}</T> : null}
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Kpi l="Taxa de sucesso" v={pct(s.suc)} cor={emp ? corSuc(s.suc, E.find((e) => e.id === emp)?.metaSuc || 0) : undefined} />
        <Kpi l="Entregues" v={num(s.ent)} />
        <Kpi l="Insucessos" v={num(s.fal)} />
        <Kpi l="Horas" v={num(s.hr, 1)} />
        <Kpi l="Ganho por hora" v={s.hr ? brl(valor / s.hr) : '—'} />
        <Kpi l="Dias com registro" v={num(s.dias)} />
      </View>

      {G && (avisos.length || abertos.length) ? (
        <Card style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="h2">Precisa de atenção</T>
          {abertos.length ? <Botao tipo="sec" titulo={`${abertos.length} pedido(s) de liberação`} onPress={() => nav.ir({ tela: 'fechamento' })} /> : null}
          {avisos.map((a) => <T key={a}>{a}</T>)}
        </Card>
      ) : null}

      {!G ? (
        <Card>
          <T v="h2">Hoje</T>
          {doHoje.length ? doHoje.map((r) => <Linha key={r.mot} titulo={`${num(r.dia.ent)} entregues`} sub={`${num(r.dia.fal)} insucessos`} direita={brl(r.dia.gan)}
            onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} />)
            : <><T v="mut">Nenhum registro hoje.</T><Botao titulo="Registrar o dia" tipo="acao" onPress={() => nav.ir({ tela: 'registro' })} /></>}
        </Card>
      ) : null}

      {pior && pior.dia.fal > 0 ? (
        <Card>
          <T v="h2">Onde estão os insucessos</T>
          <T>Pior dia: {semana(pior.data)} {dbr(pior.data)}, {num(pior.dia.fal)} insucessos em {num(pior.dia.ent + pior.dia.fal)} pacotes ({pct(pior.dia.ent / (pior.dia.ent + pior.dia.fal))} de sucesso).</T>
          {alvoSuc ? <T v="mut">{naMeta} de {comPacotes.length} {comPacotes.length === 1 ? 'dia' : 'dias'} na meta de {num(alvoSuc, 0)}%</T> : null}
        </Card>
      ) : null}
      <Card>
        <T v="h2">Evolução por semana</T>
        {semanas.filter((x) => x.i * 7 < ultimoDia(mes)).map((x) => (
          <View key={x.i} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="mut">{dbr(`${mes}-${String(x.i * 7 + 1).padStart(2, '0')}`)} em diante</T><T v="m">{brl(x.v)}</T></View>
            <Barra valor={x.v / mx} />
          </View>
        ))}
      </Card>

      {!emp ? (
        <Card>
          <T v="h2">Por empresa</T>
          {porEmpresa(lista, E).map((x) => <Linha key={x.id} titulo={x.nome} sub={`${num(x.ent)} entregues · taxa ${pct(x.suc)}`} direita={brl(x.ger)} />)}
          {!lista.length ? <T v="mut">Sem registros neste mês.</T> : null}
        </Card>
      ) : null}
      {G ? (
        <Card>
          <T v="h2">Motoristas</T>
          {porMotorista(lista, app.nome).map((m, i) => <Linha key={m.id} titulo={`${i + 1}. ${m.nome}`} sub={`${num(m.ent)} entregues · taxa ${pct(m.suc)}`} direita={brl(m.ger)} />)}
          {!lista.length ? <T v="mut">Sem registros neste mês.</T> : null}
        </Card>
      ) : null}
    </>
  );
}
