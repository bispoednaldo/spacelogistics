// Pendências do gestor: tudo o que espera uma ação, resolvido aqui mesmo
import React, { useState } from 'react';
import { View } from 'react-native';
import { confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Campo, Card, Discreto, Marca, T, TI } from '../ui';
import { Previsto } from '../analises';
import { C, E } from '../theme';
import { brl, dbr, num, parseBR, semana } from '../format';
import { plural } from '../stats';
import { nomeQuinzena, type Conferir } from '../pendencias';

// cartão do topo do Início (some quando não há nada)
export function CartaoPendencias() {
  const app = useApp(), nav = useNav(), P = app.pendencias;
  if (!P.total) return null;
  return (
    <Card style={{ borderColor: C.act }}>
      <TI n="pendencias" size={18} cor={C.act} style={{ fontSize: 16 }}>Pendências · {P.total}</TI>
      {P.titulos.slice(0, 3).map((t, i) => <T key={i}>{t}</T>)}
      <Botao tipo="sec" titulo="Ver todas" rotulo={`Ver todas as pendências, ${P.total}`} onPress={() => nav.ir({ tela: 'pendencias' })} />
    </Card>
  );
}

const Grupo = ({ titulo, n, children }: { titulo: string; n: number; children: React.ReactNode }) => (
  <View style={{ gap: E.s2 }}><T v="h2">{titulo} · {n}</T>{children}</View>
);
const dupla = { flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 } as const, meia = { flexGrow: 1, flexBasis: '45%' } as const;

export default function Pendencias() {
  const app = useApp(), nav = useNav(), P = app.pendencias;
  const [feitos, setFeitos] = useState<Conferir[]>([]); // conferidos nesta visita: podem ser desfeitos
  const [aberto, setAberto] = useState(''), [valor, setValor] = useState(''), [erro, setErro] = useState('');
  // resposta de vários pedidos de uma vez (só com dois ou mais pedidos abertos)
  const varios = P.pedidos.length > 1, [sel, setSel] = useState<string[]>([]), [feito, setFeito] = useState('');
  const escolhidos = P.pedidos.filter((p) => sel.includes(p.id)).map((p) => p.id), ns = escolhidos.length;
  const responder = async (acao: 'liberar' | 'recusar') => {
    setFeito('');
    const r = await app.acao('POST', '/pedidos/lote', { ids: escolhidos.slice(0, 50), acao });
    if (!r) return;
    const n = +r.respondidos || 0;
    setSel([]); setFeito(acao === 'liberar' ? `${plural(n, 'pedido liberado', 'pedidos liberados')} por 7 dias.` : `${plural(n, 'pedido recusado', 'pedidos recusados')}.`);
  };
  // quinzenas com dois ou mais motoristas a pagar
  const juntas = [...new Set(P.pagar.map((p) => `${p.mes}|${p.q}`))].map((k) => k.split('|')).filter(([m, q]) => P.pagar.filter((p) => p.mes === m && p.q === +q).length > 1);
  const marcar = async (p: (typeof P.pagar)[number]) => {
    const r = await app.marcarPagamento(p.mot, p.mes, p.q, true, parseBR(valor));
    if (!r.ok) return setErro(r.msg || 'Não foi possível concluir.');
    setAberto(''); setValor(''); setErro('');
  };
  return (
    <>
      <T v="h1">Pendências</T>
      {!P.total ? <Card><TI n="certo" size={18} cor={C.okText}>Tudo em dia. Nenhuma pendência.</TI></Card> : null}
      {feito ? <View accessibilityLiveRegion="polite"><TI n="check" cor={C.okText}>{feito}</TI></View> : null}
      {P.pedidos.length ? (
        <Grupo titulo="Pedidos de liberação" n={P.pedidos.length}>
          {varios ? (
            <View style={{ alignItems: 'flex-start' }}>
              <Discreto titulo={ns === P.pedidos.length ? 'Desmarcar todos' : 'Marcar todos'} rotulo={`${ns === P.pedidos.length ? 'Desmarcar' : 'Marcar'} todos os pedidos`} onPress={() => setSel(ns === P.pedidos.length ? [] : P.pedidos.map((p) => p.id))} />
            </View>
          ) : null}
          {ns ? (
            <View style={dupla}>
              <Botao titulo={`Liberar ${ns}`} style={meia} rotulo={`Liberar ${plural(ns, 'pedido marcado', 'pedidos marcados')}`} onPress={() => responder('liberar')} />
              <Botao tipo="perigo" titulo={`Recusar ${ns}`} style={meia} rotulo={`Recusar ${plural(ns, 'pedido marcado', 'pedidos marcados')}`} onPress={() => confirmar(`Recusar ${plural(ns, 'pedido', 'pedidos')}?`, 'Os motoristas não poderão editar esses dias.', () => { responder('recusar'); })} />
            </View>
          ) : null}
          {P.pedidos.map((p) => (
            <Card key={p.id}>
              {varios ? (
                <Marca on={sel.includes(p.id)} rotulo={`Pedido de ${app.nome(p.mot)}, ${dbr(p.data)}`} onPress={() => { setFeito(''); setSel((L) => (L.includes(p.id) ? L.filter((x) => x !== p.id) : [...L, p.id])); }}>
                  <T v="b">{app.nome(p.mot)} · {semana(p.data)}, {dbr(p.data)}</T>
                  {p.motivo ? <T v="mut">{p.motivo}</T> : null}
                </Marca>
              ) : <>
                <T v="b">{app.nome(p.mot)} · {semana(p.data)}, {dbr(p.data)}</T>
                {p.motivo ? <T v="mut">{p.motivo}</T> : null}
              </>}
              <View style={dupla}>
                <Botao titulo="Liberar" style={meia} rotulo={`Liberar edição de ${app.nome(p.mot)} em ${dbr(p.data)}`} onPress={() => app.acao('POST', `/pedidos/${p.id}`, { acao: 'liberar' })} />
                <Botao tipo="perigo" titulo="Recusar" style={meia} rotulo={`Recusar o pedido de ${app.nome(p.mot)} em ${dbr(p.data)}`} onPress={() => app.acao('POST', `/pedidos/${p.id}`, { acao: 'recusar' })} />
              </View>
            </Card>
          ))}
        </Grupo>
      ) : null}
      {P.conferir.length || feitos.length ? (
        <Grupo titulo="Dias para conferir" n={P.conferir.length}>
          {P.conferir.map((c) => (
            <Card key={c.mot + c.data}>
              <T v="b">{app.nome(c.mot)} · {semana(c.data)}, {dbr(c.data)}</T>
              {c.motivos.map((m) => <TI key={m} n="alerta" v="t" cor={C.warnText}>{m}</TI>)}
              <View style={dupla}>
                <Botao tipo="sec" titulo="Abrir dia" style={meia} rotulo={`Abrir ${dbr(c.data)} de ${app.nome(c.mot)}`} onPress={() => nav.ir({ tela: 'registro', data: c.data, mot: c.mot })} />
                <Botao titulo="Está certo" style={meia} rotulo={`${dbr(c.data)} de ${app.nome(c.mot)} está certo`} onPress={async () => { if (await app.conferir(c.mot, c.data, c.v, true)) setFeitos((L) => [...L.filter((x) => !(x.mot === c.mot && x.data === c.data)), c]); }} />
              </View>
            </Card>
          ))}
          {feitos.filter((c) => !P.conferir.some((x) => x.mot === c.mot && x.data === c.data)).map((c) => (
            <View key={'f' + c.mot + c.data} style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
              <View style={{ flex: 1 }}><TI n="check" cor={C.okText}>{app.nome(c.mot)} · {dbr(c.data)} conferido</TI></View>
              <Discreto titulo="Desfazer" rotulo={`Desfazer a conferência de ${app.nome(c.mot)} em ${dbr(c.data)}`} onPress={async () => { if (await app.conferir(c.mot, c.data, c.v, false)) setFeitos((L) => L.filter((x) => x !== c)); }} />
            </View>
          ))}
        </Grupo>
      ) : null}
      {P.pagar.length ? (
        <Grupo titulo="Quinzenas a pagar" n={P.pagar.length}>
          {juntas.map(([m, q]) => (
            <Botao key={m + q} titulo={P.pagar.some((p) => p.mes !== P.pagar[0].mes || p.q !== P.pagar[0].q) ? `Pagar vários · ${nomeQuinzena(m, +q)}` : 'Pagar vários'} rotulo={`Pagar vários motoristas, ${nomeQuinzena(m, +q)}`} onPress={() => nav.ir({ tela: 'quinzena', data: m, id: 'q' + q, pagar: true })} />
          ))}
          {P.pagar.map((p) => {
            const k = p.mot + p.mes + p.q, nome = app.nome(p.mot);
            return (
              <Card key={k}>
                <View style={{ flexDirection: 'row', gap: E.s2 }}>
                  <View style={{ flex: 1 }}><T v="b">{nome} · {nomeQuinzena(p.mes, p.q)}</T><T v="mut">{plural(p.dias, 'dia', 'dias')}</T><Previsto mot={p.mot} mes={p.mes} q={p.q} /></View>
                  <T v="h2">{brl(p.ger)}</T>
                </View>
                {aberto === k ? <>
                  <Campo rotulo="Valor pago (R$, opcional)" value={valor} onChangeText={(t) => { setValor(t); setErro(''); }} keyboardType="decimal-pad" placeholder={num(p.ger, 2)} erro={erro} />
                  <T v="mut">Em branco, vale o ganho bruto da quinzena ({brl(p.ger)}).</T>
                  <View style={dupla}>
                    <Botao tipo="sec" titulo="Cancelar" style={meia} onPress={() => { setAberto(''); setErro(''); }} />
                    <Botao titulo="Confirmar pago" style={meia} onPress={() => marcar(p)} />
                  </View>
                </> : (
                  <View style={dupla}>
                    <Botao tipo="sec" titulo="Ver fechamento" style={meia} rotulo={`Ver fechamento da ${nomeQuinzena(p.mes, p.q)}`} onPress={() => nav.ir({ tela: 'quinzena', data: p.mes, id: 'q' + p.q })} />
                    <Botao titulo="Marcar como pago" style={meia} rotulo={`Marcar como pago: ${nome}, ${nomeQuinzena(p.mes, p.q)}`} onPress={() => { setAberto(k); setValor(''); setErro(''); }} />
                  </View>
                )}
              </Card>
            );
          })}
        </Grupo>
      ) : null}
      {P.semRegistro.length ? (
        <Grupo titulo="Sem registro" n={P.semRegistro.length}>
          {P.semRegistro.map((a) => (
            <Card key={a.mot}>
              <T v="b">{app.nome(a.mot)}</T>
              <T v="mut">Sem registro há {a.dias} dias · último em {dbr(a.ultimo)}</T>
              <Botao tipo="sec" titulo="Ver ficha" rotulo={`Ver ficha de ${app.nome(a.mot)}`} onPress={() => nav.ir({ tela: 'motorista', mot: a.mot, data: app.hoje().slice(0, 7) })} />
            </Card>
          ))}
        </Grupo>
      ) : null}
    </>
  );
}
