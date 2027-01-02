import React, { useEffect, useRef, useState } from 'react';
import CALC from '../calc';
import { Text, View } from 'react-native';
import { C, F } from '../theme';
import * as Clipboard from 'expo-clipboard';
import { avisar, useApp } from '../store';
import { Abas, Botao, Card, MesEstado, Seletor, T } from '../ui';
import { brl, dataBR, nomeMes, num, pct, semana, somaMes, ultimoDia } from '../format';
import { fmtH, plural, porEmpresa, porMotorista, recorte, somar } from '../stats';
import { compartilharBinario, compartilharPdf } from '../arquivos';
import { htmlRelatorio, type DadosRelatorio } from '../relatorio';
import { xlsxRelatorio } from '../planilha';

// evita que um texto digitado vire fórmula na planilha
const seguro = (v: string) => (/^[=+\-@]/.test(v) && !/^-[\d.,]+$/.test(v) ? "'" + v : v);
const CUR = '"R$" #,##0.00', DUR = '[h]"h"mm"min"';
const dur = (h?: number) => Math.round((+(h || 0)) * 60) / 1440; // duração do Excel: soma e aparece como 7h20min
const sinal = (x: number, suf: string) => (isNaN(x) ? 'sem base' : (x >= 0 ? '+' : '-') + num(Math.abs(x), 2).replace(/,00$/, '') + suf);

// todas as contas do relatório (período, comparação, tabelas, PDF e Excel). Também serve ao Fechamento da quinzena (PDF por motorista)
export type Par = { mes: string; per: 'q' | 'm'; qz: 'q1' | 'q2'; esc: 'g' | 'm' | 'e'; quem: string };
export function calcRelatorio(app: ReturnType<typeof useApp>, { mes, per, qz, esc, quem }: Par) {
  const hoje = app.hoje(), G = app.gestor;
  const tipo = per === 'm' ? 'm' : qz;
  const opcoes: [string, string][] = esc === 'm' ? app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome]) : app.empresas.map((e) => [e.id, e.nome]);
  const alvo = esc === 'g' ? '' : opcoes.some(([v]) => v === quem) ? quem : opcoes[0]?.[0] || '';
  const nome = opcoes.find(([v]) => v === alvo)?.[1] || '';

  const periodo = (t: string, m: string) => {
    const a = t === 'q2' ? 16 : 1, b = t === 'q1' ? 15 : ultimoDia(m), pd = (n: number) => `${m}-${String(n).padStart(2, '0')}`;
    const Lb = app.registros.filter((r) => r.data >= pd(a) && r.data <= pd(b) && (esc !== 'm' || r.mot === alvo));
    // as despesas são por dia, não por empresa: a tabela de despesas usa os dias inteiros
    const L = esc === 'e' ? recorte(Lb, alvo) : Lb;
    // cronológico; no mesmo dia, por nome do motorista (mesma ordem do PDF da web)
    const ord = (X: typeof L) => X.slice().reverse().sort((p, q) => (p.data < q.data ? -1 : p.data > q.data ? 1 : app.nome(p.mot).localeCompare(app.nome(q.mot), 'pt-BR')));
    return { L: ord(L), Lb: ord(Lb), ini: pd(a), fim: pd(b) };
  };
  const at = periodo(tipo, mes), x = somar(at.L);
  const bruto = G || esc === 'e', valor = bruto ? x.ger : x.liq;
  // comparação com o período anterior (quinzena anterior ou mês anterior)
  const tAnt = tipo === 'q1' ? 'q2' : tipo === 'q2' ? 'q1' : 'm', mAnt = tipo === 'q2' ? mes : somaMes(mes, -1);
  const an = somar(periodo(tAnt, mAnt).L), va = bruto ? an.ger : an.liq;
  const rotAnt = tAnt === 'm' ? 'mês anterior' : tAnt === 'q1' ? '1ª quinzena' : `2ª quinzena de ${nomeMes(mAnt).split(' ')[0]}`;
  const comp = at.L.length && an.dias ? `vs ${rotAnt}: ganho ${sinal(va > 0 ? ((valor - va) / va) * 100 : NaN, '%')}, taxa ${sinal((x.suc - an.suc) * 100, ' pp')}, pacotes ${sinal(an.ent ? ((x.ent - an.ent) / an.ent) * 100 : NaN, '%')}` : '';

  const dG = at.L.length && an.dias && va > 0 ? ((valor - va) / va) * 100 : NaN;
  const compG = isNaN(dG) ? 'Sem período anterior para comparar' : `${num(Math.abs(dG), 2).replace(/,00$/, '')}% vs ${rotAnt}`;
  const liquido = !bruto;
  const comMot = G && esc !== 'm', comEmp = esc !== 'e';
  // uma linha por motorista (gestor) e por empresa em cada dia, cada uma com os próprios valores; despesas (por dia) ficam na primeira linha do dia
  const det = at.L.flatMap((r) => {
    const ids = comEmp ? [...new Set((r.dia.rotas || []).map((o: any) => o.emp || app.empresas[0]?.id || ''))] : [''];
    const partes = ids.length > 1 ? ids.flatMap((id) => { const x = recorte([r], id)[0]; return x ? [{ r: x, emp: app.empresas.find((e) => e.id === id)?.nome || '—' }] : []; }) : [{ r, emp: comEmp ? (app.empresas.find((e) => e.id === ids[0])?.nome || (r.dia.rotas?.[0] as any)?.en || '—') : '' }];
    return partes.map((q, i) => ({ data: r.data, mot: r.mot, emp: q.emp, ent: q.r.dia.ent, fal: q.r.dia.fal, hr: q.r.dia.hr, gan: q.r.dia.gan, bon: (+q.r.dia.bon || 0) + (+(q.r.dia.bex || 0)), dep: i === 0 ? r.dia.dep || 0 : 0 }));
  }).sort((p, q) => (p.data < q.data ? -1 : p.data > q.data ? 1 : app.nome(p.mot).localeCompare(app.nome(q.mot), 'pt-BR') || p.emp.localeCompare(q.emp, 'pt-BR')));
  const cab = ['Data', ...(comMot ? ['Motorista'] : []), ...(comEmp ? ['Empresa'] : []), 'Entregues', 'Insucessos', 'Horas', 'Ganho', 'Bônus', ...(liquido ? ['Despesas', 'Líquido'] : [])];
  const linhas = det.map((d) => [dataBR(d.data), ...(comMot ? [app.nome(d.mot)] : []), ...(comEmp ? [d.emp] : []), num(d.ent), num(d.fal), d.hr ? fmtH(d.hr) : '—', num(d.gan - d.bon, 2), num(d.bon, 2),
    ...(liquido ? [num(d.dep, 2), num(d.gan - d.dep, 2)] : [])]);
  // copiar para planilha: horas em decimal (texto como 7h20min não soma)
  const iH = cab.indexOf('Horas'), paraCopiar = [cab.map((c, i) => (i === iH ? 'Horas (decimal)' : c)), ...linhas.map((l, n) => l.map((c, i) => (i === iH ? num(det[n].hr, 2) : c)))];
  const titulo = [tipo === 'm' ? 'Relatório mensal' : `Relatório quinzenal · ${tipo === 'q1' ? '1ª' : '2ª'} quinzena`].join('');
  const arquivo = `spacelogistics-${tipo === 'm' ? 'mensal' : 'quinzenal-' + tipo.slice(1)}-${mes}${esc === 'g' ? '' : '-' + (esc === 'm' ? 'motorista' : 'empresa') + '-' + (nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'x')}`;
  const rot = bruto ? 'Ganho total' : 'Líquido';
  // três blocos, um por linha e sempre nesta ordem: dinheiro, trabalho feito e médias (igual ao PDF da web)
  const vm = (v: number) => (isNaN(v) ? '—' : brl(v));
  const indicadores: DadosRelatorio['indicadores'] = [
    [bruto ? 'De onde vem o ganho total' : 'De onde vem o líquido', [['Ganho sem bônus', brl(x.ger - x.bon)], ['Bônus', brl(x.bon)], ...(liquido ? [['Ganho total com bônus', brl(x.ger)], ['Despesas', brl(x.dep)]] as [string, string][] : [])]],
    ['Trabalho no período', [['Dias trabalhados', num(x.dias)], ['Horas trabalhadas', x.hr ? fmtH(x.hr) : '—'], ['Pacotes entregues', num(x.ent)], ['Insucessos', num(x.fal)]]],
    ['Médias', [['Pacotes por hora', isNaN(x.pph) ? '—' : num(x.pph)], ['Ganho total por pacote', vm(x.ppp)], [`${rot} por hora`, vm(x.rh)], [`${rot} por parada`, vm(x.rpar)]]],
  ];
  const emps = esc !== 'e' ? porEmpresa(at.L, app.empresas) : [], mots = G && esc === 'g' ? porMotorista(at.L, app.nome) : [];
  // despesas só existem para o próprio motorista (ficam no aparelho); uma linha por lançamento
  const itens = !G ? at.Lb.flatMap((r) => (r.dia.desp || []).map((d) => ({ k: r.data, cat: d.cat, val: +d.val || 0 }))) : [];
  const totDesp = itens.reduce((a, d) => a + d.val, 0);
  const tabelas = [
    { titulo: 'Detalhamento diário', cab, linhas, esq: 1 + (comMot ? 1 : 0) + (comEmp ? 1 : 0),
      total: [`Total · ${plural(x.dias, 'dia', 'dias')}`, ...(comMot ? [''] : []), ...(comEmp ? [''] : []), num(x.ent), num(x.fal), x.hr ? fmtH(x.hr) : '—', num(x.ger - x.bon, 2), num(x.bon, 2), ...(liquido ? [num(x.dep, 2), num(x.liq, 2)] : [])] },
    ...(esc === 'e' && G ? (() => { const m = porMotorista(at.L, app.nome); return m.length ? [{ titulo: 'Desempenho dos motoristas', cab: ['Motorista', 'Dias trabalhados', 'Entregues', 'Insucessos', 'Taxa', 'Ganho', 'Bônus'], linhas: m.map((o) => [o.nome, num(o.dias), num(o.ent), num(o.fal), pct(o.suc), brl(o.ger - o.bon), brl(o.bon)]) }] : []; })() : []),
    ...(esc === 'e' && !G ? (() => { const m = porEmpresa(at.L, app.empresas); return m.length ? [{ titulo: 'Desempenho por empresas', cab: ['Empresa', 'Dias trabalhados', 'Entregues', 'Insucessos', 'Taxa', 'Ganho', 'Bônus'], linhas: m.map((o) => [o.nome, num(o.dias), num(o.ent), num(o.fal), pct(o.suc), brl(o.ger - o.bon), brl(o.bon)]) }] : []; })() : []),
    ...(emps.length > 1 ? [{ titulo: 'Por empresa', cab: ['Empresa', 'Rotas', 'Entregues', 'Taxa', 'Ganho', 'Bônus'], linhas: emps.map((o) => [o.nome, num(o.rotas), num(o.ent), pct(o.suc), brl(o.ger - o.bon), brl(o.bon)]) }] : []),
    ...(mots.length > 1 ? [{ titulo: 'Por motorista', cab: ['Motorista', 'Rotas', 'Entregues', 'Taxa', 'Ganho', 'Bônus'], linhas: mots.map((o) => [o.nome, num(o.rotas), num(o.ent), pct(o.suc), brl(o.ger - o.bon), brl(o.bon)]) }] : []),
    ...(itens.length ? [{ titulo: 'Despesas', cab: ['Data', 'Tipo', 'Valor', '%'], esq: 2, linhas: itens.map((d) => [dataBR(d.k), d.cat, brl(d.val), pct(totDesp ? d.val / totDesp : 0)]), total: ['Total', '', brl(totDesp), '100,00%'] }] : []),
  ];
  // relatório Geral do motorista: nome · veículo · placa
  const sub = esc === 'g' && !G ? [app.eu.nome, app.eu.veic, app.eu.placa].filter(Boolean).join(' · ') : nome;
  const faixa = `${dataBR(at.ini)} a ${dataBR(at.fim)}`;
  const vazio = !at.L.length;
  const dadosPdf = () => ({
    titulo, sub, escopo: (esc === 'm' ? 'Motorista' : esc === 'e' ? 'Empresa' : undefined) as DadosRelatorio['escopo'], faixa, ini: at.ini, fim: at.fim,
    heroRotulo: bruto ? 'Ganho total com bônus' : 'Ganho líquido', heroValor: brl(valor), comp, compG, compGUp: !(dG < 0),
    taxa: x.suc, taxaTxt: pct(x.suc), ent: num(x.ent), fal: num(x.fal), indicadores, tabelas,
    nota: bruto ? (esc === 'e' && !G ? 'Ganho = pacotes x valor + valor fixo, sem o bônus. Ganho total = ganho + bônus. No relatório por empresa as despesas não entram, porque são lançadas por dia.' : 'Ganho = pacotes x valor + valor fixo, sem o bônus. Ganho total = ganho + bônus.') : 'Ganho = pacotes x valor + valor fixo, sem o bônus. Líquido = ganho + bônus − despesas.',
  });
  const gerarXlsx = () => {
    const dd = (k: string) => dataBR(k);
    const dias = { cab, fmt: [undefined, ...(comMot ? [undefined] : []), ...(comEmp ? [undefined] : []), '0', '0', DUR, CUR, CUR, ...(liquido ? [CUR, CUR] : [])] as (string | undefined)[],
      linhas: det.map((d) => [dd(d.data), ...(comMot ? [app.nome(d.mot)] : []), ...(comEmp ? [d.emp] : []), d.ent, d.fal, dur(d.hr), d.gan - d.bon, d.bon, ...(liquido ? [d.dep, d.gan - d.dep] : [])]) };
    const rotas = { cab: ['Data', 'Dia', 'Rota', 'Início', 'Término', 'Horas', 'Pacotes entregues', 'Insucessos', 'Taxa de sucesso', 'Valor por pacote', 'Ganho dos pacotes', 'Valor fixo', 'Paradas', 'Empresa', 'Motorista'],
      fmt: [undefined, undefined, undefined, undefined, undefined, DUR, '0', '0', '0.00%', CUR, CUR, CUR, '0', undefined, undefined] as (string | undefined)[],
      linhas: at.L.flatMap((r) => r.dia.rotas.map((o, i) => [dd(r.data), semana(r.data), o.nome || CALC.nomeAuto(i), o.ini || '', o.fim || '', dur(o.hr), o.ent, o.fal, o.ent + o.fal ? o.ent / (o.ent + o.fal) : null,
        +o.un || 0, o.ent * (+o.un || 0), +o.fx || 0, +o.par || 0, app.empresas.find((e) => e.id === o.emp)?.nome || o.en || '', app.nome(r.mot)])) };
    const resumo: [string, number | string, string?][] = [
      [bruto ? 'Ganho total com bônus' : 'Ganho líquido', valor, CUR], ...(liquido ? [['Ganho total com bônus', x.ger, CUR] as [string, number, string]] : []), ['Ganho sem bônus', x.ger - x.bon, CUR], ['Bônus', x.bon, CUR], ...(liquido ? [['Despesas', x.dep, CUR] as [string, number, string]] : []),
      ['Pacotes entregues', x.ent, '0'], ['Insucessos', x.fal, '0'], ['Taxa de sucesso', isNaN(x.suc) ? '' : x.suc, '0.00%'], ['Dias trabalhados', x.dias, '0'], ['Horas trabalhadas', dur(x.hr), DUR], ['Paradas', x.par, '0'],
      ['Ganho total por pacote', isNaN(x.ppp) ? '' : x.ppp, CUR], [`${rot} por hora`, isNaN(x.rh) ? '' : x.rh, CUR], [`${rot} por parada`, isNaN(x.rpar) ? '' : x.rpar, CUR], ['Pacotes por hora', isNaN(x.pph) ? '' : Math.round(x.pph), '0'],
    ];
    const dsp = esc === 'e' ? (G ? porMotorista(at.L, app.nome) : porEmpresa(at.L, app.empresas)) : [];
    const desempenho = dsp.length ? { nome: G ? 'Desempenho motoristas' : 'Desempenho empresas', cab: [G ? 'Motorista' : 'Empresa', 'Dias trabalhados', 'Entregues', 'Insucessos', 'Taxa', 'Ganho', 'Bônus'],
      fmt: [undefined, '0', '0', '0', '0.00%', CUR, CUR] as (string | undefined)[], linhas: dsp.map((o) => [o.nome, o.dias, o.ent, o.fal, isNaN(o.suc) ? null : o.suc, o.ger - o.bon, o.bon]) } : undefined;
    return xlsxRelatorio({ desempenho, titulo: titulo + (sub ? ' · ' + sub : ''), faixa, sub, resumo, dias, rotas, despesas: !G ? itens : undefined });
  };

  return { tipo, opcoes, alvo, nome, at, x, bruto, valor, comp, faixa, vazio, dadosPdf, gerarXlsx, arquivo, paraCopiar };
}

export default function Relatorios() {
  const app = useApp(), hoje = app.hoje(), G = app.gestor;
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [per, setPer] = useState<'q' | 'm'>('q');
  const [qz, setQz] = useState<'q1' | 'q2'>(+hoje.slice(8) > 15 ? 'q2' : 'q1');
  const [esc, setEsc] = useState<'g' | 'm' | 'e'>('g');
  const [quem, setQuem] = useState('');
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  const R = calcRelatorio(app, { mes, per, qz, esc, quem });
  const { alvo, nome, opcoes, x, bruto, valor, comp, faixa, dadosPdf, gerarXlsx, arquivo, paraCopiar } = R;
  const pronto = app.mesEstado(mes).estado === 'ok';
  const vazio = R.vazio || !pronto;
  // abre na quinzena anterior quando a corrente ainda não tem registros
  const ajustado = useRef(false);
  useEffect(() => {
    if (ajustado.current || !app.boot) return;
    ajustado.current = true;
    const a = +hoje.slice(8) > 15 ? 16 : 1, b = a === 1 ? 15 : ultimoDia(mes);
    const tem = app.registros.some((r) => r.data >= `${mes}-${String(a).padStart(2, '0')}` && r.data <= `${mes}-${String(b).padStart(2, '0')}`);
    if (tem || mes !== hoje.slice(0, 7)) return;
    if (a === 16) setQz('q1'); else { setMes(somaMes(mes, -1)); setQz('q2'); }
  }, []);
  return (
    <>
      <T v="h1">Relatórios</T>
      <Card>
        <Seletor rotulo="1. Escolha o mês" valor={mes} onChange={setMes}
          opcoes={[...new Set([hoje.slice(0, 7), mes, ...app.boot!.meses])].sort().reverse().map((m) => [m, nomeMes(m)] as [string, string])} />
        <T v="mut" style={{ marginTop: 4 }}>2. Escolha o período</T>
        <Abas opcoes={[['q', 'Quinzena'], ['m', 'Mês completo']]} valor={per} onChange={setPer} />
        {per === 'q' ? <Seletor rotulo="Quinzena" valor={qz} onChange={setQz} opcoes={[['q1', '1ª quinzena (dias 1 a 15)'], ['q2', '2ª quinzena (dia 16 ao fim)']]} /> : null}
        <T v="mut">3. Tipo de relatório</T>
        <Abas opcoes={[['g', 'Geral'], ...(G ? [['m', 'Por motorista'] as ['m', string]] : []), ['e', 'Por empresa']]} valor={esc} onChange={(v) => { setEsc(v); setQuem(''); }} />
        {esc !== 'g' ? <Seletor rotulo={esc === 'm' ? 'Motorista' : 'Empresa'} valor={alvo} onChange={setQuem} opcoes={opcoes} /> : null}
      </Card>
      <MesEstado mes={mes} />
      {pronto ? <Card>
        <T v="b">{faixa}</T>
        {esc === 'g' ? <T v="mut">Geral</T> : (
          <View style={{ backgroundColor: C.deep, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, borderLeftWidth: 5, borderLeftColor: C.orange }}>
            <Text style={{ fontFamily: F.tb, fontSize: 12, letterSpacing: 1, color: C.cyan }}>{esc === 'm' ? 'MOTORISTA' : 'EMPRESA'}</Text>
            <Text style={{ fontFamily: F.h, fontSize: 20, color: C.white }}>{nome}</Text>
          </View>
        )}
        {vazio ? <T v="mut">Sem registros neste período. Escolha outro mês ou período.</T> : <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[['Dias', num(x.dias)], ['Entregues', num(x.ent)], ['Taxa', pct(x.suc)], [bruto ? 'Ganho total' : 'Líquido', brl(valor)]].map(([l, v]) => (
              <View key={l} style={{ width: '47%' }}><T v="mut">{l}</T><T v="h2">{v}</T></View>
            ))}
          </View>
          {comp ? <T v="mut">{comp}</T> : null}
        </>}
      </Card> : null}
      <T v="mut">4. Exportar</T>
      <Botao titulo="Salvar em PDF" off={vazio} onPress={() => compartilharPdf(htmlRelatorio(dadosPdf()), arquivo)} />
      <Botao tipo="sec" titulo="Exportar para Excel (.xlsx)" off={vazio} onPress={() =>
        compartilharBinario(`${arquivo}.xlsx`, gerarXlsx(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')} />
      <Botao tipo="sec" titulo="Copiar dados para planilha" off={vazio} onPress={async () => {
        await Clipboard.setStringAsync(paraCopiar.map((l) => l.map(seguro).join('\t')).join('\n'));
        avisar('Dados copiados', 'Cole numa planilha.');
      }} />
    </>
  );
}
