import React, { useEffect, useState } from 'react';
import { useLembrado } from '../lembrar';
import { C, E } from '../theme';
import { useApp } from '../store';
import { useNav } from '../nav';
import { CartaoDia, csvDias, empresasDoDia } from '../analises';
import { Botao, Campo, Card, Icone, MesEstado, Seletor, SeletorMes, T } from '../ui';
import { brl, dbr, num, pct, semana } from '../format';
import { compartilharTexto } from '../arquivos';
import { fmtH, plural, somar } from '../stats';
import { Pressable, View } from 'react-native';

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Dias({ mes: mG, onMes }: { mes?: string; onMes?: (m: string) => void }) {
  const app = useApp(), nav = useNav(), hoje = app.hoje(), G = app.gestor;
  const [mProp, setMProp] = useLembrado('dias.mes', hoje.slice(0, 7));
  // gestor: o mês vem do cabeçalho; motorista: seletor no corpo
  const mes = G && mG ? mG : mProp, setMes = (m: string) => (G && onMes ? onMes(m) : setMProp(m));
  const [emp, setEmp] = useLembrado('dias.emp', '');
  const [per, setPer] = useLembrado('dias.per', '');
  const [mot, setMot] = useLembrado('dias.mot', '');
  const [q, setQ] = useLembrado('dias.q', '');
  const [limite, setLimite] = useState(40);
  useEffect(() => { app.garantirMes(mes); }, [mes, app.boot]);
  useEffect(() => { setLimite(40); }, [mes, emp, per, mot, q]);
  const todas = app.registros.filter((r) => r.data.startsWith(mes));
  const L = todas.filter((r) => (!mot || r.mot === mot) && (!emp || r.dia.rotas.some((x) => (x.emp || app.empresas[0]?.id) === emp))
    && (per !== '1' || +r.data.slice(8) <= 15) && (per !== '2' || +r.data.slice(8) > 15) && (!q.trim() || semAcento(`${semana(r.data)} ${dbr(r.data)} ${app.nome(r.mot)} ${empresasDoDia(r, (id) => app.empresas.find((e) => e.id === id)?.nome || '')}`).includes(semAcento(q.trim()))));
  const pronto = app.mesEstado(mes).estado === 'ok';
  const tot = somar(L);
  const pedidos = app.boot!.pedidos.filter((p) => p.status === 'aberto' && p.mot === app.eu.id).map((p) => p.data);
  const fechado = app.boot!.fechamento.fechados.includes(mes);
  const mots = [...new Set(todas.map((r) => r.mot))];
  const [abre, setAbre] = useState(false);
  const ativos = [mot && app.nome(mot), emp && (app.empresas.find((e) => e.id === emp)?.nome || 'Empresa'), per && (per === '1' ? '1ª quinzena' : '2ª quinzena')].filter(Boolean).join(', ');
  return (
    <>
      <T v="h1">Dias</T>
      {G ? null : <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />}
      <MesEstado mes={mes} />
      {!pronto ? null : <>
      <Campo rotulo="Buscar dias" value={q} onChangeText={setQ} placeholder={G ? 'Buscar dia, motorista ou empresa' : 'Ex.: 12/12 ou sáb'} autoCorrect={false} accessibilityHint="Filtra a lista de dias abaixo" />
      {todas.length ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: abre }} onPress={() => setAbre(!abre)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: E.s2, borderWidth: 1, borderColor: C.ctl, borderRadius: 12, paddingHorizontal: 12, backgroundColor: C.card }}>
          <T style={{ flex: 1 }}><T v="b">Filtros</T>{ativos ? ': ' + ativos : ''}</T><Icone n={abre ? 'chevron_c' : 'chevron_b'} size={14} cor={C.mut} />
        </Pressable>
      ) : null}
      {!abre ? null : <>
      {G && mots.length > 1 ? <Seletor rotulo="Motorista" opcoes={[['', 'Todos os motoristas'], ...mots.map((i) => [i, app.nome(i)] as [string, string])]} valor={mot} onChange={setMot} /> : null}
      {todas.length && app.empresas.length > 1 ? <Seletor rotulo="Empresa" opcoes={[['', 'Todas as empresas'], ...app.empresas.map((e) => [e.id, e.nome] as [string, string])]} valor={emp} onChange={setEmp} /> : null}
      {todas.length ? <Seletor rotulo="Período" opcoes={[['', 'Mês inteiro'], ['1', '1ª quinzena (1 a 15)'], ['2', '2ª quinzena (16 em diante)']]} valor={per} onChange={setPer} /> : null}
      {ativos ? <Botao tipo="sec" titulo="Limpar filtros" onPress={() => { setMot(''); setEmp(''); setPer(''); }} /> : null}
      </>}
      {fechado ? <Card><T v="mut">{G ? 'Mês fechado para os motoristas. Você pode editar normalmente.' : 'Mês fechado. Para corrigir um dia, peça ao gestor para liberar a edição.'}</T></Card> : null}
      {L.length ? (
        <Card style={{ backgroundColor: C.seg }}>
          <T v="b">Total do período · {plural(tot.dias, 'dia', 'dias')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s2 }}>
            {[['Entregues', num(tot.ent)], ['Taxa', pct(tot.suc)], ['Horas', fmtH(tot.hr)],
              [G ? 'Ganho' : 'Ganho bruto', brl(tot.ger)], ...(G ? [] : [['Despesas', brl(tot.dep)], ['Líquido', brl(tot.liq)]])].map(([l, v]) => (
              <View key={l} style={{ width: G ? '50%' : '33.333%', paddingRight: E.s2 }}><T v="mut">{l}</T><T v="b">{v}</T></View>
            ))}
          </View>
        </Card>
      ) : null}
      {L.slice(0, limite).map((r) => (
        <CartaoDia key={r.data + r.mot} r={r} liquido={!G} motorista={G ? app.nome(r.mot) : undefined} empresas={empresasDoDia(r, (id) => app.empresas.find((e) => e.id === id)?.nome || '')}
          bloqueado={app.travado(r.data, r.mot)} pedido={!G && pedidos.includes(r.data)} conferir={G ? app.motivosDe(r.mot, r.data) : undefined} onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} />
      ))}
      {L.length > limite ? <Botao tipo="sec" titulo={`Mostrar mais (${L.length - limite} restantes)`} onPress={() => setLimite((n) => n + 50)} /> : null}
      {!L.length ? <Card><T v="mut">{todas.length ? 'Nenhum registro com esses filtros.' : 'Nenhum registro neste mês.'}</T>
        {todas.length ? <Botao tipo="sec" titulo="Limpar filtros" onPress={() => { setMot(''); setQ(''); setEmp(''); setPer(''); }} /> : null}</Card> : null}
      {L.length ? <Botao tipo="sec" titulo="Compartilhar CSV" onPress={() => compartilharTexto(`dias-${mes}.csv`, csvDias(L, app, !G, G), 'text/csv')} /> : null}
      </>}
    </>
  );
}
