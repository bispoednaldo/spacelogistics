import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { avisar, useApp } from '../store';
import { Abas, Botao, Card, Seletor, T } from '../ui';
import { brl, dataBR, nomeMes, num, pct, somaMes, ultimoDia } from '../format';
import { fmtH, porEmpresa, porMotorista, recorte, somar } from '../stats';
import { compartilharPdf, compartilharTexto } from '../arquivos';
import { htmlRelatorio } from '../relatorio';

// evita que um texto digitado vire fórmula na planilha
const seguro = (v: string) => (/^[=+\-@]/.test(v) && !/^-[\d.,]+$/.test(v) ? "'" + v : v);
const cel = (v: string) => '"' + seguro(v).replace(/"/g, '""') + '"';
const sinal = (x: number, suf: string) => (isNaN(x) ? 'sem base' : (x >= 0 ? '+' : '-') + num(Math.abs(x), 2).replace(/,00$/, '') + suf);

export default function Relatorios() {
  const app = useApp(), hoje = app.hoje(), G = app.gestor;
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [per, setPer] = useState<'q' | 'm'>('q');
  const [qz, setQz] = useState<'q1' | 'q2'>(+hoje.slice(8) > 15 ? 'q2' : 'q1');
  const [esc, setEsc] = useState<'g' | 'm' | 'e'>('g');
  const [quem, setQuem] = useState('');
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  const tipo = per === 'm' ? 'm' : qz;
  const opcoes: [string, string][] = esc === 'm' ? app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome]) : app.empresas.map((e) => [e.id, e.nome]);
  const alvo = esc === 'g' ? '' : opcoes.some(([v]) => v === quem) ? quem : opcoes[0]?.[0] || '';
  const nome = opcoes.find(([v]) => v === alvo)?.[1] || '';

  const periodo = (t: string, m: string) => {
    const a = t === 'q2' ? 16 : 1, b = t === 'q1' ? 15 : ultimoDia(m), pd = (n: number) => `${m}-${String(n).padStart(2, '0')}`;
    let L = app.registros.filter((r) => r.data >= pd(a) && r.data <= pd(b) && (esc !== 'm' || r.mot === alvo));
    if (esc === 'e') L = recorte(L, alvo);
    return { L: L.slice().reverse(), ini: pd(a), fim: pd(b) };
  };
  const at = periodo(tipo, mes), x = somar(at.L);
  const bruto = G || esc === 'e', valor = bruto ? x.ger : x.liq;
  // comparação com o período anterior (quinzena anterior ou mês anterior)
  const tAnt = tipo === 'q1' ? 'q2' : tipo === 'q2' ? 'q1' : 'm', mAnt = tipo === 'q2' ? mes : somaMes(mes, -1);
  const an = somar(periodo(tAnt, mAnt).L), va = bruto ? an.ger : an.liq;
  const rotAnt = tAnt === 'm' ? 'mês anterior' : tAnt === 'q1' ? '1ª quinzena' : `2ª quinzena de ${nomeMes(mAnt).split(' ')[0]}`;
  const comp = at.L.length && an.dias ? `vs ${rotAnt}: ganho ${sinal(va > 0 ? ((valor - va) / va) * 100 : NaN, '%')}, taxa ${sinal((x.suc - an.suc) * 100, ' pp')}, pacotes ${sinal(an.ent ? ((x.ent - an.ent) / an.ent) * 100 : NaN, '%')}` : '';

  const liquido = !bruto;
  const cab = ['Data', ...(G ? ['Motorista'] : []), 'Entregues', 'Insucessos', 'Horas', 'Ganho', ...(liquido ? ['Despesas', 'Líquido'] : [])];
  const linhas = at.L.map((r) => [dataBR(r.data), ...(G ? [app.nome(r.mot)] : []), num(r.dia.ent), num(r.dia.fal), num(r.dia.hr, 2), num(r.dia.gan, 2),
    ...(liquido ? [num(r.dia.dep || 0, 2), num(r.dia.gan - (r.dia.dep || 0), 2)] : [])]);
  const titulo = [tipo === 'm' ? 'Relatório mensal' : `Relatório quinzenal ${tipo === 'q1' ? '1ª' : '2ª'} quinzena`, nome].filter(Boolean).join(' · ');
  const arquivo = `spacelogistics-${tipo === 'm' ? 'mensal' : 'quinzenal-' + tipo.slice(1)}-${mes}`;
  const rot = bruto ? 'Bruto' : 'Líquido';
  const indicadores: [string, string][] = [
    [bruto ? 'Ganho bruto' : 'Ganho líquido', brl(valor)], ['Bônus', brl(x.bon)], ['Pacotes entregues', num(x.ent)], ['Insucessos', num(x.fal)], ['Taxa de sucesso', pct(x.suc)],
    ['Dias trabalhados', num(x.dias)], ['Horas trabalhadas', x.hr ? fmtH(x.hr) : '—'], ['Bruto por pacote', isNaN(x.ppp) ? '—' : brl(x.ppp)],
    [`${rot} por hora`, isNaN(x.rh) ? '—' : brl(x.rh)], [`${rot} por parada`, isNaN(x.rpar) ? '—' : brl(x.rpar)], ['Pacotes por hora', isNaN(x.pph) ? '—' : num(x.pph)],
    ...(liquido ? [['Despesas', brl(x.dep)] as [string, string]] : []),
  ];
  const resumos = [
    ...(esc !== 'e' && porEmpresa(at.L, app.empresas).length > 1 ? porEmpresa(at.L, app.empresas).map((o) => `${o.nome}: ${brl(o.ger)} · ${num(o.ent)} entregues · taxa ${pct(o.suc)}`) : []),
    ...(G && esc !== 'm' && porMotorista(at.L, app.nome).length > 1 ? porMotorista(at.L, app.nome).map((o) => `${o.nome}: ${brl(o.ger)} · ${num(o.ent)} entregues · taxa ${pct(o.suc)}`) : []),
  ];
  const faixa = `${dataBR(at.ini)} a ${dataBR(at.fim)}`;
  const vazio = !at.L.length;

  return (
    <>
      <T v="h1">Relatórios</T>
      <Card>
        <Seletor rotulo="1. Escolha o mês" valor={mes} onChange={setMes}
          opcoes={[...new Set([hoje.slice(0, 7), mes, ...app.boot!.meses])].sort().reverse().map((m) => [m, nomeMes(m)] as [string, string])} />
        <T v="mut">2. Escolha o período</T>
        <Abas opcoes={[['q', 'Quinzena'], ['m', 'Mês completo']]} valor={per} onChange={setPer} />
        {per === 'q' ? <Seletor rotulo="Quinzena" valor={qz} onChange={setQz} opcoes={[['q1', '1ª quinzena (dias 1 a 15)'], ['q2', '2ª quinzena (dia 16 ao fim)']]} /> : null}
        <T v="mut">3. Tipo de relatório</T>
        <Abas opcoes={[['g', 'Geral'], ...(G ? [['m', 'Por motorista'] as ['m', string]] : []), ['e', 'Por empresa']]} valor={esc} onChange={(v) => { setEsc(v); setQuem(''); }} />
        {esc !== 'g' ? <Seletor rotulo={esc === 'm' ? 'Motorista' : 'Empresa'} valor={alvo} onChange={setQuem} opcoes={opcoes} /> : null}
      </Card>
      <Card>
        <T v="b">{faixa}</T>
        <T v="mut">{nome || 'Geral'}</T>
        {vazio ? <T v="mut">Sem registros neste período. Escolha outro mês ou período.</T> : <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[['Dias', num(x.dias)], ['Entregues', num(x.ent)], ['Taxa', pct(x.suc)], [bruto ? 'Ganho bruto' : 'Líquido', brl(valor)]].map(([l, v]) => (
              <View key={l} style={{ width: '47%' }}><T v="mut">{l}</T><T v="h2">{v}</T></View>
            ))}
          </View>
          {comp ? <T v="mut">{comp}</T> : null}
        </>}
      </Card>
      <T v="mut">4. Exportar</T>
      <Botao titulo="Salvar em PDF" off={vazio} onPress={() => compartilharPdf(htmlRelatorio({ titulo, faixa, indicadores, resumos, comp, cab, linhas }))} />
      <Botao tipo="sec" titulo="Exportar para Excel (CSV)" off={vazio} onPress={() =>
        compartilharTexto(`${arquivo}.csv`, '\ufeff' + [cab, ...linhas].map((l) => l.map(cel).join(';')).join('\r\n'), 'text/csv')} />
      <Botao tipo="sec" titulo="Copiar dados para planilha" off={vazio} onPress={async () => {
        await Clipboard.setStringAsync([cab, ...linhas].map((l) => l.map(seguro).join('\t')).join('\n'));
        avisar('Dados copiados', 'Cole numa planilha.');
      }} />
    </>
  );
}
