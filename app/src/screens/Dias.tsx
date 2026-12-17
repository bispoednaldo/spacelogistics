import React, { useEffect, useState } from 'react';
import { useLembrado } from '../lembrar';
import { Pressable, View } from 'react-native';
import { useApp } from '../store';
import { useNav } from '../nav';
import { Campo, Card, Icone, Seletor, SeletorMes, T, s } from '../ui';
import { C } from '../theme';
import { brl, dbr, num, pct, semana } from '../format';
import { fmtH, plural } from '../stats';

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
      <Card>
        {fechado ? <T v="mut">{G ? 'Mês fechado para os motoristas. Você pode editar normalmente.' : 'Mês fechado. Para corrigir um dia, peça ao gestor para liberar a edição.'}</T> : null}
        <View>
          {L.map((r, i) => {
            const d = r.dia, t = d.ent + d.fal, bloq = app.travado(r.data, r.mot);
            return (
              <Pressable key={r.data + r.mot} accessibilityRole="button" onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })}
                style={({ pressed }) => [s.linha, { alignItems: 'flex-start' }, i === L.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {bloq ? <Icone n="cadeado" size={13} cor={C.mut} /> : null}
                    <T v="b">{semana(r.data)}, {dbr(r.data)}{G ? ' · ' + app.nome(r.mot) : ''}</T>
                  </View>
                  <T v="mut">{[plural(d.ent, 'entregue', 'entregues'), d.fal ? plural(d.fal, 'insucesso', 'insucessos') : '', t ? pct(d.ent / t) : '', d.bon + d.bex ? `bônus ${brl(d.bon + d.bex)}` : ''].filter(Boolean).join(' · ')}</T>
                  <T v="mut">{[d.hr ? fmtH(d.hr) : '', d.par ? `${num(d.par)} paradas` : ''].filter(Boolean).join(' · ')}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}><T v="b">{brl(d.gan - (d.dep || 0))}</T>{!G && d.dep ? <T v="mut">bruto {brl(d.gan)}</T> : null}</View>
              </Pressable>
            );
          })}
        </View>
        {!L.length ? <T v="mut">{todas.length ? 'Nenhum dia corresponde ao filtro.' : 'Nenhum registro neste mês.'}</T> : null}
      </Card>
    </>
  );
}
