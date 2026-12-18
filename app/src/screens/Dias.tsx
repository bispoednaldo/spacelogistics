import React, { useEffect, useState } from 'react';
import { useLembrado } from '../lembrar';
import { useApp } from '../store';
import { useNav } from '../nav';
import { CartaoDia, empresasDoDia } from '../analises';
import { Campo, Card, Seletor, SeletorMes, T } from '../ui';
import { dbr, semana } from '../format';

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Dias() {
  const app = useApp(), nav = useNav(), hoje = app.hoje(), G = app.gestor;
  const [mes, setMes] = useLembrado('dias.mes', hoje.slice(0, 7));
  const [mot, setMot] = useLembrado('dias.mot', '');
  const [q, setQ] = useLembrado('dias.q', '');
  useEffect(() => { app.garantirMes(mes); }, [mes, app.boot]);
  const todas = app.registros.filter((r) => r.data.startsWith(mes));
  const L = todas.filter((r) => (!mot || r.mot === mot) && (!q.trim() || semAcento(`${semana(r.data)} ${dbr(r.data)} ${app.nome(r.mot)}`).includes(semAcento(q.trim()))));
  const fechado = app.boot!.fechamento.fechados.includes(mes);
  const mots = [...new Set(todas.map((r) => r.mot))];
  return (
    <>
      <T v="h1">Dias</T>
      <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />
      {todas.length >= 6 || q ? <Campo rotulo="Buscar dias" value={q} onChangeText={setQ} placeholder={G ? 'Buscar dia ou motorista' : 'Ex.: 12/12 ou sáb'} autoCorrect={false} /> : null}
      {G && mots.length > 1 ? <Seletor rotulo="Motorista" opcoes={[['', 'Todos os motoristas'], ...mots.map((i) => [i, app.nome(i)] as [string, string])]} valor={mot} onChange={setMot} /> : null}
      {fechado ? <Card><T v="mut">{G ? 'Mês fechado para os motoristas. Você pode editar normalmente.' : 'Mês fechado. Para corrigir um dia, peça ao gestor para liberar a edição.'}</T></Card> : null}
      {L.map((r) => (
        <CartaoDia key={r.data + r.mot} r={r} liquido={!G} motorista={G ? app.nome(r.mot) : undefined} empresas={empresasDoDia(r, (id) => app.empresas.find((e) => e.id === id)?.nome || '')}
          bloqueado={app.travado(r.data, r.mot)} onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} />
      ))}
      {!L.length ? <Card><T v="mut">{todas.length ? 'Nenhum dia corresponde ao filtro.' : 'Nenhum registro neste mês.'}</T></Card> : null}
    </>
  );
}
