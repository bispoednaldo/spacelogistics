import React, { useEffect, useState } from 'react';
import { useLembrado } from '../lembrar';
import { useApp } from '../store';
import { useNav } from '../nav';
import { CartaoDia, empresasDoDia } from '../analises';
import { Botao, Campo, Card, Seletor, SeletorMes, T } from '../ui';
import { dbr, semana } from '../format';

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
  useEffect(() => { app.garantirMes(mes); }, [mes, app.boot]);
  const todas = app.registros.filter((r) => r.data.startsWith(mes));
  const L = todas.filter((r) => (!mot || r.mot === mot) && (!emp || r.dia.rotas.some((x) => (x.emp || app.empresas[0]?.id) === emp))
    && (per !== '1' || +r.data.slice(8) <= 15) && (per !== '2' || +r.data.slice(8) > 15) && (!q.trim() || semAcento(`${semana(r.data)} ${dbr(r.data)} ${app.nome(r.mot)} ${empresasDoDia(r, (id) => app.empresas.find((e) => e.id === id)?.nome || '')}`).includes(semAcento(q.trim()))));
  const fechado = app.boot!.fechamento.fechados.includes(mes);
  const mots = [...new Set(todas.map((r) => r.mot))];
  return (
    <>
      <T v="h1">Dias</T>
      {G ? null : <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />}
      {todas.length >= 6 || q ? <Campo rotulo="Buscar dias" value={q} onChangeText={setQ} placeholder={G ? 'Buscar dia, motorista ou empresa' : 'Ex.: 12/12 ou sáb'} autoCorrect={false} /> : null}
      {G && mots.length > 1 ? <Seletor rotulo="Motorista" opcoes={[['', 'Todos os motoristas'], ...mots.map((i) => [i, app.nome(i)] as [string, string])]} valor={mot} onChange={setMot} /> : null}
      {todas.length && app.empresas.length > 1 ? <Seletor rotulo="Empresa" opcoes={[['', 'Todas as empresas'], ...app.empresas.map((e) => [e.id, e.nome] as [string, string])]} valor={emp} onChange={setEmp} /> : null}
      {todas.length ? <Seletor rotulo="Período" opcoes={[['', 'Mês inteiro'], ['1', '1ª quinzena (1 a 15)'], ['2', '2ª quinzena (16 em diante)']]} valor={per} onChange={setPer} /> : null}
      {fechado ? <Card><T v="mut">{G ? 'Mês fechado para os motoristas. Você pode editar normalmente.' : 'Mês fechado. Para corrigir um dia, peça ao gestor para liberar a edição.'}</T></Card> : null}
      {L.map((r) => (
        <CartaoDia key={r.data + r.mot} r={r} liquido={!G} motorista={G ? app.nome(r.mot) : undefined} empresas={empresasDoDia(r, (id) => app.empresas.find((e) => e.id === id)?.nome || '')}
          bloqueado={app.travado(r.data, r.mot)} onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} />
      ))}
      {!L.length ? <Card><T v="mut">{todas.length ? 'Nenhum registro com esses filtros.' : 'Nenhum registro neste mês.'}</T>
        {todas.length ? <Botao tipo="sec" titulo="Limpar filtros" onPress={() => { setMot(''); setQ(''); setEmp(''); setPer(''); }} /> : null}</Card> : null}
    </>
  );
}
