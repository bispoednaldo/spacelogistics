// Pagamentos (gestor): cada empresa fecha e paga do seu jeito. A baixa é por motorista, empresa e período
import React, { useState } from 'react';
import { View } from 'react-native';
import CALC, { type PagamentoItem } from '../calc';
import { confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Campo, Card, Discreto, Marca, T, TI } from '../ui';
import { C, E } from '../theme';
import { brl, diaDoInstante, num, parseBR } from '../format';
import { plural } from '../stats';

export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const chave = (p: PagamentoItem) => [p.mot, p.emp, p.ini].join('|');
const Grupo = ({ titulo, n, children }: { titulo: string; n: number; children: React.ReactNode }) => (
  <View style={{ gap: E.s2 }}><T v="h2">{titulo} · {n}</T>{children}</View>
);
const dupla = { flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 } as const, meia = { flexGrow: 1, flexBasis: '45%' } as const;

// quando vence. Em atraso, só o gestor vê em destaque
export function Previsto({ p }: { p: PagamentoItem }) {
  const app = useApp(), t = CALC.textoPrevisto(p, app.hoje(), !app.gestor), at = p.atraso && app.gestor;
  return t ? <T v={at ? 'b' : 'mut'} cor={at ? C.errText : undefined} style={{ fontSize: 13 }}>{t}</T> : null;
}
const Linha = ({ titulo, p, valor, children }: { titulo: string; p: PagamentoItem; valor: number; children?: React.ReactNode }) => (
  <Card>
    <View style={{ flexDirection: 'row', gap: E.s2 }}>
      <View style={{ flex: 1 }}>
        <T v="b">{titulo}</T>
        <T v="mut">{cap(CALC.nomePeriodo(p.ini, p.fim))} · {plural(p.dias, 'dia', 'dias')}</T>
        {p.ger - p.falta >= 0.005 ? <T v="mut">Já pagos: {brl(p.ger - p.falta)}</T> : null}
        <Previsto p={p} />
      </View>
      <T v="h2">{brl(valor)}</T>
    </View>
    {children}
  </Card>
);

// períodos fechados que faltam pagar. Aqui e em Pendências (lá, só os que já venceram)
export function PagarAgora({ L, titulo = 'Pagamentos a fazer' }: { L: PagamentoItem[]; titulo?: string }) {
  const app = useApp();
  const [aberto, setAberto] = useState(''), [valor, setValor] = useState(''), [erro, setErro] = useState(''), [msg, setMsg] = useState('');
  const [fora, setFora] = useState<string[]>([]); // desmarcados: a seleção começa com todos
  const grupos = [...new Set(L.map((p) => `${p.emp}|${p.ini}`))].map((k) => ({ k: 'g' + k, G: L.filter((p) => `${p.emp}|${p.ini}` === k) })).filter((x) => x.G.length > 1);
  const abrir = (k: string) => { setAberto(k); setValor(''); setErro(''); setMsg(''); setFora([]); };
  const pagar = async (itens: PagamentoItem[], v?: number) => {
    const r = await app.baixar(itens.flatMap((p) => CALC.itensBaixa(p, v)), true);
    if (!r.ok) return setErro(r.msg || 'Não foi possível concluir.');
    abrir(''); setMsg(itens.length === 1 ? `Pagamento marcado: ${app.nome(itens[0].mot)}, ${itens[0].nome}.` : r.marcados < itens.length ? `${plural(r.marcados, 'marcado', 'marcados')}. Os outros já estavam pagos.` : `${itens.length} pagamentos marcados.`);
  };
  // em branco vale o ganho bruto; o que foi digitado precisa ser um valor de verdade (0 é aceito)
  const confirmar1 = (p: PagamentoItem) => {
    const t = valor.trim(), v = parseBR(t);
    if (t && (!/^[\d.,\sR$]+$/.test(t) || !/\d/.test(t) || !(v >= 0) || v > 1e6)) return setErro('Valor inválido. Use de 0 a 1.000.000,00 ou deixe em branco.');
    pagar([p], t ? v : undefined);
  };
  return (
    <>
      {msg ? <View accessibilityLiveRegion="polite"><TI n="check" cor={C.okText}>{msg}</TI></View> : null}
      {L.length ? (
        <Grupo titulo={titulo} n={L.length}>
          {grupos.map(({ k, G }) => {
            const per = `${G[0].nome}, ${CALC.nomePeriodo(G[0].ini, G[0].fim)}`, sel = G.filter((p) => !fora.includes(p.mot)), todos = sel.length === G.length;
            return aberto !== k ? (
              <Card key={k}>
                <T v="b">{per}: {G.length} motoristas</T>
                <Botao tipo="sec" titulo="Pagar vários" rotulo={`Pagar vários motoristas, ${per}`} onPress={() => abrir(k)} />
              </Card>
            ) : (
              <Card key={k}>
                <T v="b">{per}</T>
                <T v="mut">Vale o ganho bruto de cada um. Para informar outro valor, marque o motorista separadamente.</T>
                <View style={{ alignItems: 'flex-start', marginLeft: -E.s2 }}><Discreto titulo={todos ? 'Desmarcar todos' : 'Marcar todos'} rotulo={`${todos ? 'Desmarcar' : 'Marcar'} todos os motoristas`} onPress={() => setFora(todos ? G.map((p) => p.mot) : [])} /></View>
                {G.map((p) => (
                  <Marca key={p.mot} on={!fora.includes(p.mot)} rotulo={`${app.nome(p.mot)}, ${brl(p.falta)}`} onPress={() => setFora((F) => (F.includes(p.mot) ? F.filter((x) => x !== p.mot) : [...F, p.mot]))}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: E.s2 }}><T v="b" style={{ flexShrink: 1 }}>{app.nome(p.mot)}</T><T>{brl(p.falta)}</T></View>
                  </Marca>
                ))}
                <T v="b">{plural(sel.length, 'selecionado', 'selecionados')} · {brl(sel.reduce((a, p) => a + p.falta, 0))}</T>
                {erro ? <View accessibilityLiveRegion="polite"><T cor={C.errText}>{erro}</T></View> : null}
                <View style={dupla}>
                  <Botao tipo="sec" titulo="Cancelar" style={meia} onPress={() => abrir('')} />
                  <Botao titulo={`Marcar ${sel.length} como ${sel.length === 1 ? 'pago' : 'pagos'}`} style={meia} off={!sel.length} onPress={() => pagar(sel)} />
                </View>
              </Card>
            );
          })}
          {L.map((p) => {
            const k = chave(p), nome = app.nome(p.mot);
            return (
              <Linha key={k} titulo={`${nome} · ${p.nome}`} p={p} valor={p.falta}>
                {aberto === k ? <>
                  <Campo rotulo="Valor pago (R$, opcional)" value={valor} onChangeText={(t) => { setValor(t); setErro(''); }} keyboardType="decimal-pad" placeholder={num(p.falta, 2)} erro={erro} />
                  <T v="mut">Em branco, vale o ganho bruto do período ({brl(p.falta)}).</T>
                  <View style={dupla}>
                    <Botao tipo="sec" titulo="Cancelar" style={meia} onPress={() => abrir('')} />
                    <Botao titulo="Confirmar pago" style={meia} onPress={() => confirmar1(p)} />
                  </View>
                </> : <Botao titulo="Marcar como pago" rotulo={`Marcar como pago: ${nome}, ${p.nome}, ${CALC.nomePeriodo(p.ini, p.fim)}`} onPress={() => abrir(k)} />}
              </Linha>
            );
          })}
        </Grupo>
      ) : null}
    </>
  );
}

export default function Pagamentos() {
  const app = useApp(), nav = useNav(), L = app.pagLista, dev = L.filter((p) => p.vence), av = L.filter((p) => !p.aberto && !p.pago && !p.vence), ab = L.filter((p) => p.aberto && !p.pago);
  const [erro, setErro] = useState('');
  const soma = (X: PagamentoItem[]) => X.reduce((a, p) => a + p.falta, 0);
  const feitos = app.baixas.filter((p) => p.fim >= app.boot!.desde).map((p) => {
    // o informado; senão, o ganho bruto da hora do pagamento; nas antigas, o dos dias que ela cobre
    const s = p.valor == null && p.bruto == null ? CALC.situacao(app.registros, [p], p.mot, p.ini, p.fim) : null;
    return { p, v: s ? (s.estado ? s.pago : null) : (p.valor ?? p.bruto) };
  }).filter((x) => x.v != null).sort((a, b) => (a.p.em < b.p.em ? 1 : -1)).slice(0, 40);
  const amais = CALC.pagoAMais(app.registros, app.baixas, app.boot!.desde);
  return (
    <>
      <T v="h1">Pagamentos</T>
      <Card style={{ flexDirection: 'row', gap: E.s3 }}>
        <View style={{ flex: 1 }}><T v="mut">A pagar agora</T><T v="h2">{brl(soma(dev))}</T></View>
        <View style={{ flex: 1 }}><T v="mut">A vencer</T><T v="h2">{brl(soma([...av, ...ab]))}</T></View>
      </Card>
      {dev.length ? null : <Card><TI n="certo" size={18} cor={C.okText}>Nenhum pagamento a fazer hoje.</TI></Card>}
      <PagarAgora L={dev} />
      <PagarAgora L={av} titulo="A vencer" />
      {ab.length ? <Grupo titulo="Em andamento" n={ab.length}>{ab.map((p) => <Linha key={chave(p)} titulo={`${app.nome(p.mot)} · ${p.nome}`} p={p} valor={p.falta} />)}</Grupo> : null}
      {erro ? <View accessibilityLiveRegion="polite"><T cor={C.errText}>{erro}</T></View> : null}
      {feitos.length ? (
        <Grupo titulo="Pagos" n={feitos.length}>
          {feitos.map(({ p, v }) => {
            const emp = p.emp == null ? 'todas as empresas' : app.empresas.find((e) => e.id === p.emp)?.nome || 'Outra empresa', per = CALC.nomePeriodo(p.ini, p.fim), dia = diaDoInstante(p.em), dif = amais.find((x) => x.p === p);
            return (
              <Card key={[p.mot, p.emp, p.ini, p.fim].join('|')}>
                <View style={{ flexDirection: 'row', gap: E.s2 }}>
                  <View style={{ flex: 1 }}><T v="b">{app.nome(p.mot)} · {emp}</T><T v="mut">{cap(per)}</T><TI n="check" cor={C.okText}>{dia ? `Pago em ${dia}` : 'Pago'}</TI>{dif ? <T v="b" cor={C.errText} style={{ fontSize: 13 }}>Os dias somam {brl(dif.v)} a menos do que na hora do pagamento.</T> : null}</View>
                  <T v="h2">{brl(v!)}</T>
                </View>
                <Botao tipo="sec" titulo="Desmarcar" rotulo={`Desmarcar o pagamento: ${app.nome(p.mot)}, ${emp}, ${per}`} onPress={() => confirmar('Desmarcar o pagamento?', `${app.nome(p.mot)}, ${emp}, ${per}: volta para "a pagar".`, () => { setErro(''); app.desfazerBaixa(p).then((r) => { if (!r.ok) setErro(r.msg || 'Não foi possível concluir.'); }); })} />
              </Card>
            );
          })}
        </Grupo>
      ) : null}
      <Botao tipo="sec" titulo="Regras de pagamento das empresas" onPress={() => nav.ir({ tela: 'config', id: 'emp' })} />
    </>
  );
}
