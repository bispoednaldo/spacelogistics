import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { avisar, useApp } from '../store';
import { Abas, Barra, Botao, Campo, Card, T } from '../ui';
import { brl, num, parseBR, pct, somaDia } from '../format';
import { somar } from '../stats';

export default function Metas() {
  const app = useApp(), hoje = app.hoje(), K = 'meta_' + app.eu.id;
  const [mes, setMes] = useState('');
  const [pv, setPv] = useState('');
  const [pt, setPt] = useState<'sem' | 'mes'>('sem');
  useEffect(() => {
    AsyncStorage.getItem(K).then((t) => {
      if (!t) return;
      const o = JSON.parse(t);
      setPt(o.pt === 'mes' ? 'mes' : 'sem'); setMes(o.mes ? num(o.mes, 2) : ''); setPv(o.pv ? String(o.pv) : '');
    });
  }, []);
  const doMes = somar(app.registros.filter((r) => r.data.startsWith(hoje.slice(0, 7))));
  const dom = somaDia(hoje, -new Date(hoje + 'T12:00:00Z').getUTCDay());
  const feito = pt === 'mes' ? doMes.ent : somar(app.registros.filter((r) => r.data >= dom && r.data <= somaDia(dom, 6))).ent;
  const vm = parseBR(mes), vp = +pv || 0;
  return (
    <>
      <T v="h1">Minhas metas</T>
      <T v="mut">Só você vê e edita. Ficam salvas neste aparelho.</T>
      <Card>
        <Campo rotulo="Meta mensal (R$)" value={mes} onChangeText={setMes} keyboardType="decimal-pad" placeholder="0,00" />
        <Barra valor={vm > 0 ? doMes.liq / vm : 0} />
        <T v="mut">{vm > 0 ? `Já fez ${brl(doMes.liq)} (${pct(Math.min(1, doMes.liq / vm))}). Faltam ${brl(Math.max(0, vm - doMes.liq))}.` : 'Defina um valor para acompanhar o progresso no Início.'}</T>
      </Card>
      <Card>
        <T v="b">Meta de pacotes entregues</T>
        <Abas opcoes={[['sem', 'Semanal'], ['mes', 'Mensal']]} valor={pt} onChange={setPt} />
        <Campo rotulo={pt === 'sem' ? 'Pacotes por semana' : 'Pacotes por mês'} value={pv} onChangeText={(t) => setPv(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="0" />
        <Barra valor={vp > 0 ? feito / vp : 0} />
        <T v="mut">{vp > 0 ? `${pt === 'sem' ? 'Esta semana' : 'Este mês'}: ${num(feito)} de ${num(vp)} pacotes (${pct(Math.min(1, feito / vp))}).` : 'Defina uma quantidade para acompanhar.'}</T>
      </Card>
      <Botao titulo="Salvar metas" onPress={async () => {
        await AsyncStorage.setItem(K, JSON.stringify({ mes: Math.max(0, vm), pv: vp, pt }));
        avisar('Metas salvas neste aparelho');
      }} />
    </>
  );
}
