// Fechamento da quinzena (gestor): uma linha por motorista, total, CSV e PDF nominal por motorista
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { avisar, confirmar, useApp } from '../store';
import { Botao, Campo, Card, MesEstado, Seletor, T, TI, Abas } from '../ui';
import { Previsto } from '../analises';
import { C, E } from '../theme';
import { brl, diaDoInstante, nomeMes, num, parseBR, pct, somaMes, ultimoDia } from '../format';
import { plural, somar } from '../stats';
import { csv } from '../csv';
import { compartilharPdf, compartilharTexto } from '../arquivos';
import { htmlRelatorio } from '../relatorio';
import { calcRelatorio } from './Relatorios';
import PassosFechamento from './PassosFechamento';

export default function FechamentoQuinzena({ data, id, pagar }: { data?: string; id?: string; pagar?: boolean }) {
  const app = useApp(), hoje = app.hoje();
  // abre na última quinzena que já terminou
  const [mes, setMes] = useState(data || (+hoje.slice(8) > 15 ? hoje.slice(0, 7) : somaMes(hoje.slice(0, 7), -1)));
  const [qz, setQz] = useState<'q1' | 'q2'>(id === 'q1' || id === 'q2' ? id : +hoje.slice(8) > 15 ? 'q1' : 'q2');
  useEffect(() => { app.garantirMes(mes); }, [mes, app.boot]);
  const pronto = app.mesEstado(mes).estado === 'ok';
  const a = qz === 'q1' ? 1 : 16, b = qz === 'q1' ? 15 : ultimoDia(mes), pd = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
  const L = app.registros.filter((r) => r.data >= pd(a) && r.data <= pd(b));
  const ids = [...new Set([...app.boot!.usuarios.filter((u) => u.motorista && u.ativo).map((u) => u.id), ...L.map((r) => r.mot)])];
  const linhas = ids.map((id) => ({ id, nome: app.nome(id), x: somar(L.filter((r) => r.mot === id)) })).sort((p, q) => q.x.ger - p.x.ger || p.nome.localeCompare(q.nome, 'pt-BR'));
  const tot = somar(L);
  const meses = [...new Set([hoje.slice(0, 7), mes, ...app.boot!.meses])].sort().reverse();
  const qn: 1 | 2 = qz === 'q1' ? 1 : 2;
  const pago = (id: string) => app.pagamentos.find((p) => p.mot === id && p.mes === mes && p.q === qn);
  // valor efetivamente pago: o informado ou, se não houve, o ganho bruto da quinzena
  const valorPago = (id: string, ger: number) => { const p = pago(id); return p ? (p.valor != null ? +p.valor : ger) : 0; };
  const statusTxt = (id: string, dias: number) => { const p = pago(id); return p ? `Pago${diaDoInstante(p.em) ? ' em ' + diaDoInstante(p.em) : ''}` : dias ? 'A pagar' : 'Sem registros'; };
  const totPago = linhas.reduce((a, { id, x }) => a + valorPago(id, x.ger), 0);
  const totAPagar = linhas.reduce((a, { id, x }) => a + (pago(id) ? 0 : x.ger), 0);
  const nPagos = linhas.filter(({ id }) => pago(id)).length, nComGanho = linhas.filter(({ id, x }) => x.dias || pago(id)).length;
  const [aberto, setAberto] = useState(''); // motorista com o campo de valor aberto
  const [valor, setValor] = useState('');
  const [erroValor, setErroValor] = useState('');
  useEffect(() => { setAberto(''); setValor(''); setErroValor(''); }, [mes, qz]);
  const gravar = async (id: string, nome: string, marcar: boolean, v?: number) => {
    const r = await app.marcarPagamento(id, mes, qn, marcar, v);
    if (!r.ok) { if (marcar) setErroValor(r.msg || 'Não foi possível concluir.'); else avisar('Não foi possível desmarcar o pagamento', r.msg || 'Tente de novo.'); return; }
    setAberto(''); setValor(''); setErroValor('');
  };
  const nomeQz = `${qz === 'q1' ? '1ª' : '2ª'} quinzena de ${nomeMes(mes)}`;

  const exportar = () => compartilharTexto(`fechamento-${mes}-${qz}.csv`, csv([
    ['Motorista', 'Dias', 'Pacotes entregues', 'Insucessos', 'Taxa de sucesso', 'Bônus', 'Ganho bruto', 'Status', 'Valor pago'],
    ...linhas.map(({ id, nome, x }) => [nome, num(x.dias), num(x.ent), num(x.fal), x.ent + x.fal ? pct(x.suc) : '', num(x.bon, 2), num(x.ger, 2), statusTxt(id, x.dias), pago(id) ? num(valorPago(id, x.ger), 2) : '']),
    [`Total · ${nomeQz}`, num(tot.dias), num(tot.ent), num(tot.fal), tot.ent + tot.fal ? pct(tot.suc) : '', num(tot.bon, 2), num(tot.ger, 2), `${nPagos} de ${nComGanho} pagos · a pagar ${num(totAPagar, 2)}`, num(totPago, 2)],
  ]), 'text/csv');
  // o PDF é o mesmo relatório nominal da tela Relatórios (quinzena, por motorista)
  const pdf = async (id: string, ger: number) => { if (app.mesEstado(mes).estado !== 'ok') { avisar('Mês ainda carregando', 'Aguarde o mês terminar de carregar para gerar o PDF.'); return false; } const rel = calcRelatorio(app, { mes, per: 'q', qz, esc: 'm', quem: id }); return compartilharPdf(htmlRelatorio({ ...rel.dadosPdf(), status: `Status do pagamento: ${statusTxt(id, 1)}${pago(id) ? ' · ' + brl(valorPago(id, ger)) : ''}` }), rel.arquivo); };

  return (
    <>
      <T v="h1">Fechamento da quinzena</T>
      <Card>
        <Seletor rotulo="Mês" valor={mes} onChange={setMes} opcoes={meses.map((m) => [m, nomeMes(m)] as [string, string])} />
        <Abas opcoes={[['q1', '1ª quinzena (1 a 15)'], ['q2', '2ª quinzena (16 em diante)']]} valor={qz} onChange={setQz} />
      </Card>
      <MesEstado mes={mes} />
      {pronto ? <>
        {L.length ? (
          <PassosFechamento key={mes + qz} mes={mes} q={qn} ini={pd(a)} fim={pd(b)} abrirPagar={!!pagar && mes === data && qz === id}
            linhas={linhas.filter(({ x }) => x.dias).map(({ id, nome, x }) => ({ id, nome, ger: x.ger, pago: !!pago(id) }))} pdf={pdf} />
        ) : null}
        <T v="mut">{nomeQz}. Ganho bruto de cada motorista: pacotes, valor fixo e bônus.</T>
        {linhas.map(({ id, nome, x }) => (
          <Card key={id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: E.s2 }}>
              <T v="b" style={{ flex: 1, fontSize: 17 }}>{nome}</T>
              <T v="h2">{brl(x.ger)}</T>
            </View>
            {x.dias ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s2 }}>
                {[['Dias', num(x.dias)], ['Pacotes', num(x.ent)], ['Taxa', x.ent + x.fal ? pct(x.suc) : '—'], ['Bônus', brl(x.bon)]].map(([l, v]) => (
                  <View key={l} style={{ width: '25%', paddingRight: E.s2 }}><T v="mut">{l}</T><T v="b">{v}</T></View>
                ))}
              </View>
            ) : <T v="mut">Sem registros nesta quinzena.</T>}
            {x.dias || pago(id) ? (() => {
              const p = pago(id), por = p?.por ? app.nome(p.por) : '';
              return (
                <View style={{ gap: E.s2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s2 }}>
                  <View accessible accessibilityLabel={p ? `${statusTxt(id, x.dias)}, ${brl(valorPago(id, x.ger))}` : undefined} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: E.s2 }}>
                    <View style={{ flex: 1 }}>
                      <TI n={p ? 'check' : null} cor={p ? C.okText : C.warnText}>{statusTxt(id, x.dias)}</TI>
                      <T v="mut">{p ? `${brl(valorPago(id, x.ger))}${por ? ' · por ' + por : ''}` : `${brl(x.ger)} a pagar`}</T>
                      {p ? null : <Previsto mot={id} mes={mes} q={qn} />}
                    </View>
                    {p ? <Botao tipo="sec" titulo="Desmarcar" rotulo={`Desmarcar pagamento de ${nome}`} onPress={() => confirmar('Desmarcar o pagamento?', `${nome} voltará para "A pagar" nesta quinzena.`, () => { gravar(id, nome, false); })} />
                      : aberto === id ? null : <Botao tipo="acao" titulo="Marcar pago" rotulo={`Marcar como pago: ${nome}`} onPress={() => { setAberto(id); setValor(''); setErroValor(''); }} />}
                  </View>
                  {!p && aberto === id ? (
                    <View style={{ gap: E.s2 }}>
                      <Campo rotulo="Valor pago (R$, opcional)" value={valor} onChangeText={(t) => { setValor(t); setErroValor(''); }} keyboardType="decimal-pad" placeholder={num(x.ger, 2)} erro={erroValor} />
                      <T v="mut">Em branco, vale o ganho bruto da quinzena ({brl(x.ger)}).</T>
                      <View style={{ flexDirection: 'row', gap: E.s2 }}>
                        <Botao tipo="sec" titulo="Cancelar" style={{ flex: 1 }} onPress={() => { setAberto(''); setErroValor(''); }} />
                        <Botao titulo="Confirmar pago" style={{ flex: 1 }} onPress={() => gravar(id, nome, true, parseBR(valor))} />
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })() : null}
            {x.dias ? <Botao tipo="sec" titulo="PDF deste motorista" onPress={() => pdf(id, x.ger)} /> : null}
          </Card>
        ))}
        {!linhas.length ? <Card><T v="mut">Nenhum motorista cadastrado.</T></Card> : null}
        <Card style={{ backgroundColor: C.seg }}>
          <T v="b">Total · {plural(tot.dias, 'dia', 'dias')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s2 }}>
            {[['Pacotes', num(tot.ent)], ['Taxa', tot.ent + tot.fal ? pct(tot.suc) : '—'], ['Bônus', brl(tot.bon)], ['Ganho bruto', brl(tot.ger)], ['Pago', brl(totPago)], ['A pagar', brl(totAPagar)]].map(([l, v]) => (
              <View key={l} style={{ width: '50%', paddingRight: E.s2 }}><T v="mut">{l}</T><T v="b">{v}</T></View>
            ))}
          </View>
          <T v="mut">{nComGanho ? `${nPagos} de ${plural(nComGanho, 'motorista', 'motoristas')} com pagamento marcado.` : 'Nenhum motorista com registros nesta quinzena.'}</T>
        </Card>
        <Botao titulo="Compartilhar CSV" off={!L.length} onPress={exportar} />
      </> : null}
    </>
  );
}
