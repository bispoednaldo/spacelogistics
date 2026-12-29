// Alertas: o que mudou, com contexto e sugestão. Sem conversa: a pessoa lê e age. As regras estão em alertas.js
import React, { useState } from 'react';
import { View } from 'react-native';
import ALERTAS, { type Alerta, type Desempenho } from '../alertas';
import { useApp } from '../store';
import { useNav, type Rota } from '../nav';
import { Botao, Card, Discreto, Icone, Selo, T, TI } from '../ui';
import { C, E } from '../theme';
import { plural } from '../stats';
import { CartaoRecado, EnviarRecado, RecadosLidos, recadosNovos } from '../recados';

const duas = { flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 } as const, meia = { flexGrow: 1, flexBasis: '45%' } as const;
const nb = (t: string) => t.replace(/R\$ /g, 'R$\u00a0'); // valor não quebra no meio da linha
type Feito = { a: Alerta; t: string };

function Corpo({ a, noInicio, feito }: { a: Alerta; noInicio?: boolean; feito?: (f: Feito) => void }) {
  const app = useApp(), nav = useNav(), [escolher, setEscolher] = useState(false);
  const t = ALERTAS.texto(a, app.boot!.alertaTextos), G = app.gestor, i = a.ir;
  const rota: Rota = i.tela === 'dia' ? { tela: 'registro', data: i.data, mot: i.mot || app.eu.id } : i.tela === 'motorista' ? { tela: 'motorista', mot: i.mot, data: app.hoje().slice(0, 7) }
    : i.tela === 'empresa' ? { tela: 'empresas', id: i.id, data: app.hoje().slice(0, 7) } : i.tela === 'liberacoes' ? { tela: 'config', id: 'fech' } : { tela: i.tela === 'meta' ? 'metas' : i.tela };
  const responder = async (r: 'resolvido' | 'inutil', m = '') => { if (await app.responderAlerta(a, r, m)) feito?.({ a, t: r === 'inutil' ? 'Certo. Vou mostrar menos alertas como este.' : G ? 'Alerta resolvido.' : 'Alerta guardado.' }); };
  const cor = a.tom === 'bom' ? C.okText : a.tom === 'atencao' ? C.warnText : C.act;
  return (
    <>
      <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
        <Icone n={a.tom === 'bom' ? 'trofeu' : a.tom === 'info' ? 'destino' : 'alerta'} size={18} cor={cor} /><T v="b" style={{ flex: 1, fontSize: 16 }}>{a.titulo}</T>
      </View>
      <T>{nb(a.fato)}</T>
      {t.contexto ? <T v="mut" style={{ fontSize: 14, lineHeight: 20 }}>{nb(t.contexto)}</T> : null}
      <View accessible accessibilityLabel={`Sugestão: ${t.sugestao}`} style={{ flexDirection: 'row', gap: E.s2 }}><View style={{ marginTop: 3 }}><Icone n="ideia" size={16} cor={C.act} /></View><T style={{ flex: 1 }}>{nb(t.sugestao)}</T></View>
      {escolher ? (
        <View style={{ gap: E.s2 }}>
          <T v="mut">O que explica?</T>
          <View style={duas}>
            {ALERTAS.MOTIVOS.map(([k, n]) => <Botao key={k} tipo="sec" titulo={n} style={meia} onPress={() => responder('resolvido', k)} />)}
          </View>
          <View style={duas}><Botao tipo="sec" titulo="Sem motivo" style={meia} onPress={() => responder('resolvido')} /><Discreto titulo="Voltar" onPress={() => setEscolher(false)} /></View>
        </View>
      ) : <>
        <View style={duas}>
          {noInicio && i.tela === 'inicio' ? null : <Botao titulo={ALERTAS.ROTULO[i.tela]} style={meia} onPress={() => (i.tela === 'inicio' ? nav.aba('inicio') : nav.ir(rota))} />}
          <Botao tipo="sec" titulo={G ? 'Já resolvi' : 'Entendi'} style={meia} onPress={() => (G ? setEscolher(true) : responder('resolvido'))} />
        </View>
        {noInicio ? null : <Discreto titulo="Não é útil" cor={C.mut} onPress={() => responder('inutil')} />}
      </>}
    </>
  );
}

// Início: o resumo de ontem em uma linha (gestor) e o alerta mais importante
export function CartaoAlertas() {
  const app = useApp(), nav = useNav(), L = app.alertas, r = app.resumoDia, tem = r && !r.vazio ? r : null, R = recadosNovos(app), n = L.length + R.length;
  if (!n && !tem) return null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <TI n="ideia" size={18} style={{ fontSize: 16 }}>{n ? `Alertas · ${n}` : 'Alertas'}</TI>
        {n > 1 || tem ? <Discreto titulo="Ver todos" rotulo="Ver todos os alertas" onPress={() => nav.ir({ tela: 'alertas' })} /> : null}
      </View>
      {tem ? <T v="mut">{tem.titulo}: {tem.dia}</T> : null}
      {n ? <View style={{ gap: E.s3, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}>{R.length ? <CartaoRecado key={R[0].id} r={R[0]} /> : <Corpo key={L[0].chave} a={L[0]} noInicio />}</View> : null}
    </Card>
  );
}

// a semana de um motorista pelos quatro pontos, com a leitura da IA (ou o texto do sistema)
function CartaoDesempenho({ d }: { d: Desempenho }) {
  const app = useApp(), nav = useNav(), t = ALERTAS.texto(d, app.boot!.alertaTextos), comp = !!d.itens[0].antes;
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: E.s2 }}>
        <View accessibilityRole="header" style={{ flexShrink: 1 }}><TI n="usuario" size={18} style={{ fontSize: 16 }}>{d.nome}</TI></View>
        {['igual', 'menos', 'novo'].includes(d.nivel) ? <T v="mut">{d.rotulo}</T> : <Selo ok={d.nivel === 'bom'}>{d.rotulo}</Selo>}
      </View>
      <T v="mut">{d.periodo}{comp ? ' · média: semanas anteriores em que rodou' : ''}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s3, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, paddingVertical: E.s3 }}>
        {d.itens.map((i) => (
          <View key={i.k} accessible accessibilityLabel={`${i.rot}: ${i.v}${i.antes ? `, média ${i.antes}` : ''}${i.tom ? (i.tom === 'bom' ? ', melhor que a média' : ', pior que a média') : ''}`} style={{ width: '50%' }}>
            <T v="mut">{i.rot}</T>
            <T v="h2" cor={i.tom === 'bom' ? C.okText : i.tom === 'ruim' ? C.errText : undefined}>{i.v}</T>
            {i.antes ? <T v="mut">média {i.antes}</T> : null}
          </View>
        ))}
      </View>
      <T>{nb(t.contexto)}</T>
      <View accessible accessibilityLabel={`Sugestão: ${t.sugestao}`} style={{ flexDirection: 'row', gap: E.s2 }}><View style={{ marginTop: 3 }}><Icone n="ideia" size={16} cor={C.act} /></View><T style={{ flex: 1 }}>{nb(t.sugestao)}</T></View>
      <Botao tipo="sec" titulo="Ver ficha" rotulo={`Ver ficha de ${d.nome}`} onPress={() => nav.ir({ tela: 'motorista', mot: d.alvo, data: app.hoje().slice(0, 7) })} />
    </Card>
  );
}
function Desempenhos() {
  const app = useApp(), [todos, setTodos] = useState(false), L = app.desempenhos, V = todos ? L : L.slice(0, 4);
  return L.length ? (
    <>
      <T v="h2">Desempenho dos motoristas</T>
      {V.map((d) => <CartaoDesempenho key={d.chave} d={d} />)}
      {L.length > V.length ? <Botao tipo="sec" titulo={`Ver mais ${plural(L.length - V.length, 'motorista', 'motoristas')}`} onPress={() => setTodos(true)} /> : null}
    </>
  ) : null;
}

export default function Alertas() {
  const app = useApp(), nav = useNav(), L = app.alertas, r = app.resumoDia, n = app.pendencias.total;
  const [feito, setFeito] = useState<Feito | null>(null);
  const t = r ? ALERTAS.texto({ ...r, ctx: [], sug: '' }, app.boot!.alertaTextos) : null;
  return (
    <>
      <T v="h1">Alertas</T>
      {feito ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
          <View style={{ flex: 1 }}><TI n="check" cor={C.okText}>{feito.t}</TI></View>
          <Discreto titulo="Desfazer" rotulo={`Desfazer: ${feito.a.titulo}`} onPress={async () => { if (await app.responderAlerta(feito.a, '')) setFeito(null); }} />
        </View>
      ) : null}
      {r && t ? (
        <Card>
          <TI n="manha" size={20} style={{ fontSize: 16 }}>{r.titulo}</TI>
          <T v="b">{r.dia}</T>
          {t.contexto ? <T>{t.contexto} {t.sugestao}</T> : null}
          {r.linhas.map((l) => <View key={l.t + l.x} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}><T><T v="b">{l.t}:</T> {nb(l.x)}</T></View>)}
          {n ? <Botao tipo="sec" titulo={`Ver ${plural(n, 'pendência', 'pendências')}`} onPress={() => nav.ir({ tela: 'pendencias' })} /> : null}
        </Card>
      ) : null}
      <Desempenhos />
      {app.gestor ? <EnviarRecado /> : recadosNovos(app).map((x) => <Card key={x.id}><CartaoRecado r={x} /></Card>)}
      {L.map((a) => <Card key={a.chave}><Corpo a={a} feito={setFeito} /></Card>)}
      {!L.length && !recadosNovos(app).length ? <Card><TI n="feito" size={20} cor={C.okText}>Nenhum alerta novo. Quando algo mudar, aparece aqui.</TI></Card> : null}
      {app.gestor ? null : <RecadosLidos />}
      <T v="mut">Os números são calculados pelo sistema. As análises e as sugestões podem ser escritas por IA.</T>
    </>
  );
}
