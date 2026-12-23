// Seções do gestor: Motorista e Empresas (indicadores e desempenho da pessoa/empresa escolhida)
import React, { useEffect, useState } from 'react';
import { useLembrado } from '../lembrar';
import { Pressable, View } from 'react-native';
import { useApp } from '../store';
import { useNav } from '../nav';
import { Barra, Card, Icone, MesEstado, Seletor, T } from '../ui';
import { brl, nomeMes, num, pct, somaMes } from '../format';
import { C } from '../theme';
import { fmtH, metaSucesso, plural, porMotorista, recorte, somar } from '../stats';
import { ComparacaoEmpresas, ComparacaoEquipe, GanhoTaxa, PorDiaSemana, PorMotorista, Quinzenas, RegistrosMes, Tendencia, UltimosMeses } from '../analises';
import { ComparaMesAnterior, ContribuicaoEmpresas, Destaque, DiasDestaque, Indicadores, diasParados, Insucessos, Ranking, corSucesso, porParada, projecao, parados, useVariacoes, type Item } from '../secoes';

function Desempenho({ tipo, mot, data, mes: mG, onMes }: { tipo: 'mot' | 'emp'; mot?: string; data?: string; mes?: string; onMes?: (m: string) => void }) {
  const app = useApp(), nav = useNav(), hoje = app.hoje(), M = tipo === 'mot';
  const opcoes: [string, string][] = M ? app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome]) : app.empresas.map((e) => [e.id, e.nome]);
  const [id, setId] = useLembrado(tipo + '.id', mot || '');
  const [mProp, setMProp] = useLembrado(tipo + '.mes', data || hoje.slice(0, 7));
  // o mês vem do cabeçalho (App), como na web
  const mes = onMes && mG ? mG : mProp, setMes = (m: string) => (onMes ? onMes(m) : setMProp(m));
  const [dm, setDm] = useState('');
  useEffect(() => { if (mot) setId(mot); if (data) setMes(data); }, [mot, data]);
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); setDm(''); }, [mes, app.boot, id]);
  const titulo = <T v="h1">{M ? 'Motorista' : 'Empresas'}</T>;
  if (!opcoes.length) return <>{titulo}<Card><T v="mut">{M ? 'Nenhum motorista cadastrado. Cadastre em Mais › Configurações › Cadastro de usuários.' : 'Nenhuma empresa cadastrada. Cadastre em Mais › Configurações › Cadastro de empresas.'}</T></Card></>;
  const atual = opcoes.some(([v]) => v === id) ? id : opcoes[0][0];
  const nome = opcoes.find(([v]) => v === atual)![1];
  const em = M ? undefined : app.empresas.find((e) => e.id === atual);
  const todos = M ? app.registros.filter((r) => r.mot === atual) : recorte(app.registros, atual);
  const L = todos.filter((r) => r.data.startsWith(mes)), x = somar(L);
  const meta = em ? em.metaSuc : metaSucesso(L, app.empresas);
  const vr = useVariacoes(L, todos, mes);
  const dp = M ? diasParados(L.map((r) => r.data), mes, hoje) : null;
  const itens: Item[] = [
    { l: 'Pacotes entregues', v: num(x.ent), d: vr.ent },
    { l: 'Insucessos', v: num(x.fal), cor: C.errText },
    { l: 'Taxa de sucesso', v: pct(x.suc), cor: corSucesso(x.suc, meta), d: vr.suc },
    { l: 'Ganho por hora', v: isNaN(x.rh) ? '—' : brl(x.rh), s: `${isNaN(x.pph) ? '—' : num(x.pph)} pacotes/h`, d: vr.rh },
    { l: 'Ganho por pacote', v: isNaN(x.ppp) ? '—' : brl(x.ppp), s: 'bruto', d: vr.ppp },
    { l: 'Paradas', v: num(x.par), s: x.par ? `${brl(x.gerPar / x.par)} por parada · ${porParada(x).split(' · ')[1] || ''}` : '' },
    { l: 'Horas trabalhadas', v: fmtH(x.hr), s: x.dias ? `${fmtH(x.hr / x.dias)} por dia` : '' },
    ...(x.bon > 0 ? [{ l: 'Bônus', v: brl(x.bon), s: 'automático + manual' }] : []),
    ...(dp ? [{ l: 'Dias não trabalhados', v: pct(dp.pct), s: `${dp.parados} de ${plural(dp.total, 'dia', 'dias')}` }] : []),
  ];
  const pronto = app.mesEstado(mes).estado === 'ok';
  const sel = !M && dm ? porMotorista(L, app.nome).find((o) => o.id === dm) : undefined;
  return (
    <>
      {titulo}
      <Seletor rotulo={M ? 'Motorista' : 'Empresa'} opcoes={opcoes} valor={atual} onChange={setId} />
      {!pronto ? <MesEstado mes={mes} /> : <>
      <Destaque rotulo={`Ganho no mês · ${nome}`} mes={mes} atual={x} anteriores={todos} extra={`${plural(x.dias, 'dia', 'dias')} · ${plural(x.rotas, 'rota', 'rotas')}`}>
        <T v="mut" cor={C.onDark}>{projecao(todos, hoje, mes, em?.metaGanho, parados(app.boot!.usuarios))}</T>
      </Destaque>
      <Indicadores itens={itens} />
      {em && em.metaGanho > 0 ? (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="b">Meta de ganhos do mês</T><T v="b">{pct(x.ger / em.metaGanho)}</T></View>
          <Barra valor={x.ger / em.metaGanho} />
          <T v="mut">{brl(x.ger)} de {brl(em.metaGanho)} · faltam {brl(Math.max(0, em.metaGanho - x.ger))}</T>
        </Card>
      ) : null}
      {L.length ? <>
        <DiasDestaque L={L} meta={meta} />
        <GanhoTaxa L={L} mes={mes} meta={meta} />
        <ComparaMesAnterior L={L} anteriores={todos} mes={mes} />
      </> : <Card><T v="mut">Sem registros de {nome} em {nomeMes(mes)}. Quando houver um dia lançado, aparecem aqui os indicadores, os gráficos e a comparação com o mês anterior.</T></Card>}
      <UltimosMeses {...(M ? { mot: atual } : { emp: atual })} meta={meta} />
      {M ? <ComparacaoEquipe L={app.registros.filter((r) => r.data.startsWith(mes))} id={atual} /> : <ComparacaoEmpresas L={app.registros.filter((r) => r.data.startsWith(mes))} id={atual} />}
      {M ? <ContribuicaoEmpresas L={L} texto="do ganho bruto" /> : <PorMotorista L={L} />}
      {L.length ? <>
        <PorDiaSemana L={L} meta={meta} />
        <Quinzenas L={L} meta={meta} mes={mes} mot={M ? atual : undefined} />
        <Insucessos L={L} meta={meta} />
      </> : null}
      {M ? null : <Ranking L={L} onNome={(i) => setDm(dm === i ? '' : i)} />}
      {sel ? (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="b">Desempenho por motorista</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar desempenho do motorista" onPress={() => setDm('')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icone n="x" size={18} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="b" style={{ flex: 1 }}>{sel.nome}</T><T v="b">{brl(sel.ger)}</T></View>
          <Indicadores itens={[{ l: 'Entregues', v: num(sel.ent) }, { l: 'Insucessos', v: num(sel.fal) }, { l: 'Taxa de sucesso', v: pct(sel.suc), cor: corSucesso(sel.suc, meta) },
            { l: 'Rotas', v: num(sel.rotas) }, { l: 'Horas', v: fmtH(sel.hr) }, ...(sel.bon > 0 ? [{ l: 'Bônus', v: brl(sel.bon) }] : [])]} />
          <Pressable accessibilityRole="button" onPress={() => nav.ir({ tela: 'motorista', mot: sel.id, data: mes })} style={{ minHeight: 44, justifyContent: 'center' }}><T v="b" cor={C.act}>Ver ficha do motorista</T></Pressable>
        </Card>
      ) : null}
      {L.length ? <Tendencia mes={mes} {...(M ? { mot: atual } : { emp: atual })} /> : null}
      <RegistrosMes L={L} mostrarMot={!M} arquivo={`registros-${mes}-${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'x'}`}
        onAbrir={(r) => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} />
      </>}
    </>
  );
}
export const Motorista = (p: { mot?: string; data?: string }) => <Desempenho tipo="mot" {...p} />;
export const Empresas = ({ id, ...p }: { id?: string; data?: string; mes?: string; onMes?: (m: string) => void }) => <Desempenho tipo="emp" {...p} mot={id} />;
