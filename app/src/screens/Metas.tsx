import React, { useEffect, useState } from 'react';
import { avisar, useApp } from '../store';
import { Abas, Barra, Botao, Campo, Card, T } from '../ui';
import { C } from '../theme';
import { brl, num, parseBR, pct, somaDia } from '../format';
import { somar } from '../stats';

export default function Metas() {
  const app = useApp(), hoje = app.hoje();
  const [mes, setMes] = useState('');
  const [pv, setPv] = useState('');
  const [pt, setPt] = useState<'sem' | 'mes'>('sem');
  const [mexeu, setMexeu] = useState(false); // quem já digitou não perde o que escreveu quando a meta do servidor chega
  const m = app.meta;
  useEffect(() => {
    if (mexeu) return;
    setPt(m?.pt === 'mes' ? 'mes' : 'sem'); setMes(m?.mes ? num(m.mes, 2) : ''); setPv(m?.pv ? String(m.pv) : '');
  }, [m?.mes, m?.pt, m?.pv]);
  const doMes = somar(app.registros.filter((r) => r.data.startsWith(hoje.slice(0, 7))));
  const dom = somaDia(hoje, -new Date(hoje + 'T12:00:00Z').getUTCDay());
  const feito = pt === 'mes' ? doMes.ent : somar(app.registros.filter((r) => r.data >= dom && r.data <= somaDia(dom, 6))).ent;
  const vm = parseBR(mes), vp = +pv || 0;
  return (
    <>
      <T v="h1">Minhas metas</T>
      <T v="mut">Só você vê e edita. Ficam salvas na sua conta e aparecem em qualquer aparelho em que você entrar.</T>
      {app.metaPend ? (
        <Card accessibilityRole="alert" style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="b">Meta guardada só neste aparelho</T>
          <T v="mut">Não foi possível enviá-la ao servidor. Ela será enviada sozinha quando a conexão voltar; até lá não aparece em outros aparelhos.</T>
        </Card>
      ) : null}
      <Card>
        <Campo rotulo="Meta mensal (R$)" value={mes} onChangeText={(t) => { setMexeu(true); setMes(t); }} keyboardType="decimal-pad" placeholder="0,00" />
        <Barra valor={vm > 0 ? doMes.liq / vm : 0} etapas rotulo="Meta mensal" />
        <T v="mut">{vm > 0 && doMes.liq >= vm ? `Meta batida: ${brl(doMes.liq)} de ${brl(vm)} (${pct(doMes.liq / vm)}).` : vm > 0 ? `Já fez ${brl(doMes.liq)} (${pct(doMes.liq / vm)}). Faltam ${brl(Math.max(0, vm - doMes.liq))}.` : 'Defina um valor para acompanhar o progresso no Início.'}</T>
      </Card>
      <Card>
        <T v="b">Meta de pacotes entregues</T>
        <Abas opcoes={[['sem', 'Semanal'], ['mes', 'Mensal']]} valor={pt} onChange={(v) => { setMexeu(true); setPt(v); }} />
        <Campo rotulo={pt === 'sem' ? 'Pacotes por semana' : 'Pacotes por mês'} value={pv} onChangeText={(t) => { setMexeu(true); setPv(t.replace(/\D/g, '')); }} keyboardType="number-pad" placeholder="0" />
        <Barra valor={vp > 0 ? feito / vp : 0} etapas rotulo="Meta de pacotes" />
        <T v="mut">{vp > 0 ? `${feito >= vp ? 'Meta batida. ' : ''}${pt === 'sem' ? 'Esta semana' : 'Este mês'}: ${num(feito)} de ${num(vp)} pacotes (${pct(feito / vp)}).` : 'Defina uma quantidade para acompanhar.'}</T>
      </Card>
      <Botao titulo="Salvar metas" onPress={async () => {
        const r = await app.salvarMeta({ mes: Math.max(0, vm), pv: vp, pt });
        if (!r.ok) return avisar('Não foi possível salvar as metas', r.msg || 'Tente de novo.');
        setMexeu(false);
        if (r.local) avisar('Metas guardadas neste aparelho', `${r.msg ? r.msg + ' ' : 'Sem conexão com o servidor. '}Elas serão enviadas à sua conta assim que for possível.`);
        else avisar('Metas salvas na sua conta');
      }} />
    </>
  );
}
