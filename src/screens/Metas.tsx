import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { avisar, useApp } from '../store';
import { Barra, Botao, Campo, Card, Chips, T } from '../ui';
import { brl, num, parseBR, pct, somaDia } from '../format';
import { somar } from '../stats';

export default function Metas() {
  const app = useApp(), hoje = app.hoje(), K = 'meta_' + app.eu.id;
  const [mes, setMes] = useState('');
  const [pv, setPv] = useState('');
  const [pt, setPt] = useState<'sem' | 'mes'>('sem');
  const [salva, setSalva] = useState({ mes: 0, pv: 0, pt: 'sem' });
  useEffect(() => {
    AsyncStorage.getItem(K).then((t) => {
      if (!t) return;
      const o = JSON.parse(t);
      setSalva(o); setPt(o.pt); setMes(o.mes ? num(o.mes, 2) : ''); setPv(o.pv ? String(o.pv) : '');
    });
  }, []);
  const doMes = somar(app.registros.filter((r) => r.data.startsWith(hoje.slice(0, 7))));
  const dom = somaDia(hoje, -new Date(hoje + 'T12:00:00Z').getUTCDay());
  const periodo = salva.pt === 'mes' ? doMes : somar(app.registros.filter((r) => r.data >= dom && r.data <= somaDia(dom, 6)));
  return (
    <>
      <T v="h1">Minhas metas</T>
      <T v="mut">Ficam só neste aparelho.</T>
      <Card>
        <T v="h2">Líquido do mês</T>
        <T v="b">{brl(doMes.liq)}{salva.mes ? ` de ${brl(salva.mes)}` : ''}</T>
        {salva.mes ? <><Barra valor={doMes.liq / salva.mes} /><T v="mut">{pct(doMes.liq / salva.mes)}</T></> : null}
        <Campo rotulo="Meta mensal (R$)" value={mes} onChangeText={setMes} keyboardType="decimal-pad" />
      </Card>
      <Card>
        <T v="h2">Pacotes {salva.pt === 'mes' ? 'no mês' : 'na semana'}</T>
        <T v="b">{num(periodo.ent)}{salva.pv ? ` de ${num(salva.pv)}` : ''}</T>
        {salva.pv ? <><Barra valor={periodo.ent / salva.pv} /><T v="mut">{pct(periodo.ent / salva.pv)}</T></> : null}
        <Chips opcoes={[['sem', 'Semanal'], ['mes', 'Mensal']]} valor={pt} onChange={setPt} />
        <Campo rotulo="Meta de pacotes" value={pv} onChangeText={(t) => setPv(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      </Card>
      <Botao titulo="Salvar metas" onPress={async () => {
        const o = { mes: Math.max(0, parseBR(mes)), pv: +pv || 0, pt };
        await AsyncStorage.setItem(K, JSON.stringify(o)); setSalva(o); avisar('Metas salvas');
      }} />
    </>
  );
}
