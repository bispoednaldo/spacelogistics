// Blocos das telas Início, Motorista e Empresas, na mesma ordem e com os mesmos textos da versão web
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle } from 'react-native-svg';
import CALC from './calc';
import { useApp } from './store';
import { useNav } from './nav';
import { Abas, Barra, Botao, Card, Icone, T, TI, s } from './ui';
import { C, E, F, escuro } from './theme';
import { brl, dbr, num, nomeMes, pct, semana, somaMes, ultimoDia } from './format';
import { fmtH, plural, porEmpresa, porMotorista, somar, type Soma } from './stats';
import type { Registro } from './types';
import { ICONES } from './icones';

export const Maiuscula = (t: string) => t[0].toUpperCase() + t.slice(1);
// série de cores com contraste mínimo de 3:1 sobre a trilha da barra, nos dois temas
const cores = () => (escuro ? ['#7FA6FF', '#18C7D8', '#C5D0E4', '#FF9457', '#35C476'] : ['#1650E0', '#0B7E8C', '#0B1F3A', '#C94509', '#56627A']);

/* comparativo com o mesmo período do mês anterior + projeção, dentro do cartão escuro */
export function Destaque({ rotulo, mes, atual, anteriores, campo = 'ger', extra, anel, meta, children }: {
  rotulo: string; mes: string; atual: Soma; anteriores: Registro[]; campo?: 'ger' | 'liq'; extra?: string; anel?: number; meta?: number; children?: React.ReactNode;
}) {
  const app = useApp(), hoje = app.hoje();
  const pm = somaMes(mes, -1), dia = mes === hoje.slice(0, 7) ? +hoje.slice(8) : ultimoDia(mes), d = Math.min(dia, ultimoDia(pm));
  const lim = `${pm}-${String(d).padStart(2, '0')}`, nm = nomeMes(pm).split(' ')[0];
  const ant = somar(anteriores.filter((r) => r.data.startsWith(pm) && r.data <= lim)), base = ant[campo], v = atual[campo];
  const dif = base > 0 ? (v - base) / base : NaN, p = anel == null ? 0 : Math.min(1, Math.max(0, anel)), circ = 2 * Math.PI * 40;
  const pa = num(Math.floor(p * 1e4 + 1e-6) / 100, 2); // para baixo: 100% só com a meta batida
  return (
    <Card escuro style={{ flexDirection: 'row', alignItems: 'center' }}>
      {anel != null ? (
        <View accessible accessibilityRole="image" accessibilityLabel={`${pa}% da meta mensal`} style={{ width: 88, height: 88, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={88} height={88} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
            <Circle cx="50" cy="50" r="40" fill="none" stroke={C.heroTrack} strokeWidth="12" />
            <Circle cx="50" cy="50" r="40" fill="none" stroke={C[`metaH${CALC.faixaMeta(p)}` as const]} strokeWidth="12" strokeDasharray={`${p * circ} ${circ}`} rotation="-90" origin="50, 50" />
          </Svg>
          <Text style={{ fontFamily: F.h, color: C.white, fontSize: 13 }}>{pa}%</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, gap: E.s1 }}>
        <T v="mut" cor={C.onDark}>{rotulo}</T>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.h, fontSize: 36, color: C.white }}>{brl(v)}</Text>
        {isFinite(dif) ? <>
          <TI n={dif >= 0 ? 'acima' : 'abaixo'} cor={dif >= 0 ? C.cyan : '#FF9457'}>{dif >= 0 ? '+' : '−'}{num(Math.abs(dif) * 100, 2)}% vs mesmo período de {nm}</TI>
          <T v="mut" cor={C.onDark}>1 a {d} de {nm}: {brl(base)}</T>
        </> : <T v="mut" cor={C.onDark}>Sem registros de 1 a {d} de {nm} para comparar.</T>}
        {extra ? <T v="mut" cor={C.onDark}>{extra}</T> : null}
        {meta && meta > 0 ? (
          <View accessible accessibilityLabel={`${pct(v / meta)} da meta de ganhos de ${brl(meta)}`} style={{ gap: 4, marginTop: E.s1 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#FFFFFF33', overflow: 'hidden' }}>
              <View style={{ height: 8, width: `${Math.max(0, Math.min(1, v / meta)) * 100}%`, backgroundColor: v / meta >= 1 ? C.ok : C.orange }} />
            </View>
            <T v="mut" cor={C.onDark}>{pct(v / meta)} da meta de {brl(meta)}</T>
          </View>
        ) : null}
        {children}
      </View>
    </Card>
  );
}
// Previsão do mês corrente
// quem saiu da equipe: o que já ganhou conta, os dias que faltam não
export const parados = (U: { id: string; ativo?: boolean }[]) => U.filter((u) => !u.ativo).map((u) => u.id);
export function projecao(L: Registro[], hoje: string, mes: string, meta = 0, fora: string[] = []) {
  if (mes !== hoje.slice(0, 7)) return '';
  const p = CALC.projetarMes(L.map((r) => ({ mot: r.mot, data: r.data, ganho: +r.dia.gan || 0 })), hoje, fora);
  return p == null ? '' : `Projeção do mês ${brl(p)}${meta > 0 ? ' · ' + pct(p / meta) + ' da meta' : ''}`;
}

// variação dos indicadores em relação ao mesmo período do mês anterior (dias 1 a d dos dois meses), para mostrar dentro dos KPIs
export function useVariacoes(L: Registro[], anteriores: Registro[], mes: string) {
  const app = useApp(), hoje = app.hoje();
  const pm = somaMes(mes, -1), dia = mes === hoje.slice(0, 7) ? +hoje.slice(8) : ultimoDia(mes), d = Math.min(dia, ultimoDia(pm));
  const lim = `${pm}-${String(d).padStart(2, '0')}`, nm = nomeMes(pm).split(' ')[0].slice(0, 3);
  const a = somar(L.filter((r) => r.data <= `${mes}-${String(d).padStart(2, '0')}`)), b = somar(anteriores.filter((r) => r.data.startsWith(pm) && r.data <= lim));
  const tem = a.dias > 0 && b.dias > 0;
  const rel = (x: number, y: number): Var => (tem && isFinite(x) && isFinite(y) && y > 0 ? { t: `${x >= y ? '+' : '−'}${num(Math.abs((x - y) / y) * 100, 1)}% vs ${nm}`, ok: x >= y } : null);
  const pp: Var = tem && isFinite(a.suc) && isFinite(b.suc) ? { t: `${a.suc >= b.suc ? '+' : '−'}${num(Math.abs(a.suc - b.suc) * 100, 2)} pp vs ${nm}`, ok: a.suc >= b.suc } : null;
  return { ent: rel(a.ent, b.ent), suc: pp, rh: rel(a.rh, b.rh), ppp: rel(a.ppp, b.ppp), pph: rel(a.pph, b.pph) };
}

export type Var = { t: string; ok: boolean } | null;
export const Variacao = ({ d }: { d: { t: string; ok: boolean } }) => <TI n={d.ok ? 'acima' : 'abaixo'} size={12} cor={d.ok ? C.okText : C.errText} style={{ fontSize: 13 }}>{d.t}</TI>;
export type Item = { l: string; v: string; s?: string; cor?: string; d?: Var };
export function Indicadores({ itens }: { itens: Item[] }) {
  return (
    <View style={[s.card, { padding: 0, gap: 0, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' }]}>
      {itens.map((k, i) => (
        <View key={k.l} style={{ width: '50%', flexGrow: 1, padding: E.s4, gap: 2, borderColor: C.line, borderTopWidth: i > 1 ? 1 : 0, borderLeftWidth: i % 2 ? 1 : 0 }}>
          <T v="mut">{k.l}</T><T v="h2" cor={k.cor}>{k.v}</T>{k.s ? <T v="mut">{k.s}</T> : null}
          {k.d ? <Variacao d={k.d} /> : null}
        </View>
      ))}
    </View>
  );
}
export const corSucesso = (suc: number, meta: number) => (!(meta > 0) || !isFinite(suc) ? undefined : suc * 100 >= meta ? C.okText : C.errText);
export const porParada = (x: Soma) => `${num(x.par)} paradas no mês${x.par && x.hrPar ? ` · ${num((x.hrPar * 60) / x.par, 1)} min cada` : ''}`;

export function Insucessos({ L }: { L: Registro[]; meta?: number }) {
  const D = L.filter((r) => r.dia.ent + r.dia.fal > 0);
  const x = somar(D), fal = x.fal;
  if (!fal) return null;
  const dias = x.dias, limpos = new Set(D.map((r) => r.data)).size - new Set(D.filter((r) => r.dia.fal > 0).map((r) => r.data)).size;
  return (
    <Card>
      <T v="b">Onde estão os insucessos</T>
      <T>{plural(fal, 'insucesso', 'insucessos')} em {num(x.ent + fal)} pacotes ({pct(x.suc)} de sucesso).</T>
      <T v="mut">Média de {num(fal / dias, 1)} por dia com registro · {plural(limpos, 'dia', 'dias')} sem nenhum insucesso</T>
    </Card>
  );
}

/* Dias de destaque: maior e menor ganho, maior e pior taxa e quantos dias ficaram na meta (reúne o que eram três blocos) */
export function DiasDestaque({ L, meta }: { L: Registro[]; meta: number }) {
  const por = new Map<string, Registro[]>();
  L.forEach((r) => por.set(r.data, [...(por.get(r.data) || []), r]));
  const D = [...por.entries()].map(([k, l]) => { const c = somar(l); return { k, ger: c.ger, ent: c.ent, fal: c.fal, tot: c.ent + c.fal, tx: c.ent / (c.ent + c.fal) }; });
  if (!D.length) return null;
  const G = D.filter((d) => d.ger > 0), Tx = D.filter((d) => d.tot > 0);
  const maior = G.length ? G.reduce((a, d) => (d.ger > a.ger ? d : a)) : null, menor = G.length > 1 ? G.reduce((a, d) => (d.ger < a.ger ? d : a)) : null;
  const melhor = Tx.length ? Tx.reduce((a, d) => (d.tx > a.tx || (d.tx === a.tx && d.tot > a.tot) ? d : a)) : null;
  const pior = Tx.length > 1 ? Tx.reduce((a, d) => (d.tx < a.tx || (d.tx === a.tx && d.tot > a.tot) ? d : a)) : null;
  const na = meta > 0 ? Tx.filter((d) => d.tx * 100 >= meta).length : 0;
  const item = (n: keyof typeof ICONES, cor: string, l: string, k: string, v: string, sub?: string) => (
    <View key={l} accessible accessibilityLabel={`${l}: ${semana(k)} ${dbr(k)}, ${v}${sub ? ', ' + sub : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: E.s3, paddingVertical: E.s2 }}>
      <Icone n={n} cor={cor} />
      <View style={{ flex: 1 }}><T v="b">{l}</T><T v="mut">{semana(k)} {dbr(k)}{sub ? ` · ${sub}` : ''}</T></View>
      <T v="b" cor={cor}>{v}</T>
    </View>
  );
  return (
    <Card>
      <T v="b">Dias de destaque</T>
      {maior ? item('acima', C.okText, 'Maior ganho em um dia', maior.k, brl(maior.ger)) : null}
      {menor && menor.k !== maior?.k ? item('abaixo', C.errText, 'Menor ganho em um dia', menor.k, brl(menor.ger)) : null}
      {melhor ? item('certo', C.okText, 'Maior taxa de sucesso em um dia', melhor.k, pct(melhor.tx), plural(melhor.ent, 'pacote', 'pacotes')) : null}
      {pior && pior.k !== melhor?.k ? item('alerta', C.errText, 'Pior taxa de sucesso em um dia', pior.k, pct(pior.tx), plural(pior.fal, 'insucesso', 'insucessos') + ' em ' + num(pior.tot)) : null}
      {meta > 0 && Tx.length ? <T v="mut">{na} de {plural(Tx.length, 'dia', 'dias')} na meta de {num(meta, 2)}%</T> : null}
    </Card>
  );
}

// dias do mês sem registro: no mês corrente contam só os dias já passados
export function diasParados(datas: string[], mes: string, hoje: string) {
  if (mes > hoje.slice(0, 7)) return null;
  const feitos = new Set(datas);
  const total = mes < hoje.slice(0, 7) ? ultimoDia(mes) : +hoje.slice(8) - (feitos.has(hoje) ? 0 : 1);
  if (total < 1) return null;
  const trab = [...feitos].filter((k) => k.startsWith(mes) && k <= hoje).length;
  return { total, parados: total - trab, pct: (total - trab) / total };
}

// Dias não trabalhados em % do mês: uma linha por motorista (equipe) ou só a própria (motorista)
export function DiasNaoTrabalhados({ L, mes, equipe }: { L: Registro[]; mes: string; equipe?: boolean }) {
  const app = useApp(), hoje = app.hoje();
  const ids = equipe ? [...new Set([...app.boot!.usuarios.filter((u) => u.motorista && u.ativo).map((u) => u.id), ...L.map((r) => r.mot)])] : [app.eu.id];
  const R = ids.map((id) => ({ id, nome: app.nome(id), d: diasParados(L.filter((r) => r.mot === id).map((r) => r.data), mes, hoje) }))
    .filter((x) => x.d).sort((a, b) => b.d!.pct - a.d!.pct);
  if (!R.length) return null;
  return (
    <Card>
      <T v="b">Dias não trabalhados</T>
      <T v="mut">Dias sem registro em % dos dias do mês{mes === hoje.slice(0, 7) ? ' até hoje' : ''}</T>
      {R.map((x) => (
        <View key={x.id} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="b" style={{ flex: 1 }}>{equipe ? x.nome : `${x.d!.parados} de ${plural(x.d!.total, 'dia', 'dias')}`}</T>
            <T v="b">{pct(x.d!.pct)}</T>
          </View>
          <Barra valor={x.d!.pct} cor={C.act} />
          {equipe ? <T v="mut">{x.d!.parados} de {plural(x.d!.total, 'dia', 'dias')}</T> : null}
        </View>
      ))}
    </Card>
  );
}

// Mesmo período do mês anterior: só o que os indicadores não trazem (ganho por dia e dias com registro).
// Pacotes, taxa e ganho por hora aparecem com a variação dentro dos próprios indicadores.
export function ComparaMesAnterior({ L, anteriores, mes, campo = 'ger', semDias }: { L: Registro[]; anteriores: Registro[]; mes: string; campo?: 'ger' | 'liq'; semDias?: boolean }) {
  const app = useApp(), hoje = app.hoje();
  const pm = somaMes(mes, -1), dia = mes === hoje.slice(0, 7) ? +hoje.slice(8) : ultimoDia(mes), d = Math.min(dia, ultimoDia(pm));
  const lim = `${pm}-${String(d).padStart(2, '0')}`, nm = nomeMes(pm).split(' ')[0];
  const a = somar(L.filter((r) => r.data <= `${mes}-${String(d).padStart(2, '0')}`)), b = somar(anteriores.filter((r) => r.data.startsWith(pm) && r.data <= lim));
  if (!b.dias || !a.dias) return null;
  const rel = (x: number, y: number) => (isFinite(x) && isFinite(y) && y > 0 ? { t: `${x >= y ? '+' : '−'}${num(Math.abs((x - y) / y) * 100, 1)}%`, ok: x >= y } : null);
  const gd = campo === 'liq' ? 'Líquido por dia' : 'Ganho por dia';
  const linhas: [string, string, string, { t: string; ok: boolean } | null][] = [
    [gd, a.dias ? brl(a[campo] / a.dias) : '—', b.dias ? brl(b[campo] / b.dias) : '—', rel(a[campo] / a.dias, b[campo] / b.dias)],
    ...(semDias ? [] : [['Dias com registro', String(a.dias), String(b.dias), null] as [string, string, string, null]]),
  ];
  return (
    <Card>
      <T v="b">Comparação com {nm}</T>
      <T v="mut">Dias 1 a {d} dos dois meses</T>
      <View style={{ flexDirection: 'row', gap: E.s2 }}>
        <View style={{ flex: 1.3 }} /><T v="mut" style={{ flex: 1, textAlign: 'right' }}>{Maiuscula(nomeMes(mes).split(' ')[0])}</T><T v="mut" style={{ flex: 1, textAlign: 'right' }}>{Maiuscula(nm)}</T>
      </View>
      {linhas.map(([l, x, y, v]) => (
        <View key={l} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s2, gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: E.s2, alignItems: 'center' }}>
            <T v="b" style={{ flex: 1.3 }}>{l}</T><T v="b" style={{ flex: 1, textAlign: 'right' }}>{x}</T><T v="mut" style={{ flex: 1, textAlign: 'right' }}>{y}</T>
          </View>
          {v ? <View style={{ alignItems: 'flex-end' }}><Variacao d={v} /></View> : null}
        </View>
      ))}
    </Card>
  );
}

type Crit = 'taxa' | 'pac' | 'ins';
export function Ranking({ L, tipo = 'mot', emp, onNome }: { L: Registro[]; tipo?: 'mot' | 'emp'; emp?: string; onNome?: (id: string) => void }) {
  const app = useApp(), K = tipo === 'emp' ? 'rank_emp' : 'rank';
  const [crit, setCrit] = useState<Crit>('taxa');
  const [todos, setTodos] = useState(false);
  useEffect(() => { AsyncStorage.getItem(K).then((v) => (v === 'pac' || v === 'ins') && setCrit(v)); }, []);
  const base = (tipo === 'emp' ? porEmpresa(L, app.empresas) : porMotorista(L, app.nome)).filter((o) => o.rotas > 0)
    .map((o) => ({ id: o.id, nome: o.nome, ent: o.ent, fal: o.fal, tx: o.suc }));
  // 1º lugar = melhor desempenho (em Insucessos, quem tem menos)
  const linhas = (crit === 'taxa' ? base.filter((o) => o.ent + o.fal > 0).sort((a, b) => b.tx - a.tx || b.ent - a.ent)
    : crit === 'pac' ? base.sort((a, b) => b.ent - a.ent) : base.sort((a, b) => a.fal - b.fal || b.ent - a.ent));
  const mx = Math.max(1, ...linhas.map((o) => (crit === 'pac' ? o.ent : o.fal)));
  const vis = todos ? linhas : linhas.slice(0, 5);
  const titulo = tipo === 'emp' ? 'Ranking de empresas' : 'Ranking de motoristas';
  return (
    <Card>
      <T v="b">{titulo}</T>
      <Abas opcoes={[['taxa', 'Taxa'], ['pac', 'Pacotes'], ['ins', 'Insucessos']]} valor={crit} onChange={(v) => { setCrit(v); AsyncStorage.setItem(K, v); }} />
      {vis.map((o, i) => (
        <Pressable key={o.id} disabled={!onNome} accessibilityRole={onNome ? 'button' : undefined} onPress={() => onNome?.(o.id)} style={{ gap: 6, paddingVertical: E.s1, minHeight: onNome ? 44 : undefined, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="b" style={{ flex: 1 }} cor={onNome ? C.act : undefined}>{i + 1}. {o.nome}</T>
            <T v="b">{crit === 'taxa' ? pct(o.tx) : num(crit === 'pac' ? o.ent : o.fal)}</T>
          </View>
          <Barra valor={crit === 'taxa' ? o.tx : (crit === 'pac' ? o.ent : o.fal) / mx} cor={cores()[i % 5]} />
        </Pressable>
      ))}
      {linhas.length > 5 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: todos }} onPress={() => setTodos(!todos)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <T v="b" cor={C.act}>{todos ? 'Ver só os 5 primeiros' : `Ver todos (${linhas.length})`}</T></Pressable> : null}
      {linhas.length ? <T v="mut">{todos || linhas.length <= 5 ? `${linhas.length} no ranking` : 'Top 5'}{onNome ? ' · toque no nome para ver o desempenho' : ''}</T> : <T v="mut">Sem registros neste mês.</T>}
    </Card>
  );
}

// um quadrado por dia com os pacotes; verde com check = taxa na meta, vermelho com seta = abaixo; tracejado = ainda não chegou
// naoTrab (motorista): rodapé com os dias sem registro, que antes era um cartão à parte
export function Calendario({ L, mes, meta, naoTrab }: { L: Registro[]; mes: string; meta: number; naoTrab?: boolean }) {
  const app = useApp(), nav = useNav(), hoje = app.hoje();
  const [sel, setSel] = useState('');
  const [lista, setLista] = useState(false);
  useEffect(() => { setSel(''); setLista(false); }, [mes]);
  const dp = naoTrab ? diasParados(L.map((r) => r.data), mes, hoje) : null;
  if (!L.length && !dp) return null;
  const ult = ultimoDia(mes), ini = new Date(mes + '-01T12:00:00').getDay();
  const porDia = new Map<string, Registro[]>();
  L.forEach((r) => porDia.set(r.data, [...(porDia.get(r.data) || []), r]));
  const media = porDia.size > 1 ? [...porDia.values()].reduce((a, x) => a + somar(x).fal, 0) / porDia.size : Infinity;
  const celas: React.ReactNode[] = Array.from({ length: ini }, (_, i) => <View key={'v' + i} style={cel} />);
  for (let n = 1; n <= ult; n++) {
    const k = `${mes}-${String(n).padStart(2, '0')}`, x = porDia.get(k), o = x ? somar(x) : null;
    const fora = !!o && o.fal > media;
    const ruim = o && meta > 0 && isFinite(o.suc) && o.suc * 100 < meta, bom = o && meta > 0 && !ruim && isFinite(o.suc);
    const estado = bom ? 'na meta' : ruim ? 'abaixo da meta' : '';
    celas.push(
      <View key={k} style={cel}>
        <Pressable disabled={!o} hitSlop={1.5} accessibilityRole={o ? 'button' : undefined} accessibilityState={{ selected: k === sel }}
          accessibilityLabel={o ? `${dbr(k)}: ${o.ent} pacotes${estado ? ', ' + estado : ''}${fora ? ', insucessos acima da média' : ''}` : `${dbr(k)}: sem registro`} onPress={() => setSel(sel === k ? '' : k)}
          style={{
            flex: 1, borderRadius: 8, padding: 3, justifyContent: 'space-between', borderWidth: k === hoje || k === sel || fora ? 2 : 1,
            borderColor: k === hoje ? C.tx : k === sel ? C.act : fora ? C.err : C.line,
            borderStyle: !o && k > hoje ? 'dashed' : 'solid', backgroundColor: bom ? C.okBg : ruim ? C.errBg : o ? C.seg : 'transparent',
          }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.t, fontSize: 11, color: C.mut }}>{n}</Text>
            {estado ? <Icone n={bom ? 'check' : 'abaixo'} size={11} cor={bom ? C.okText : C.errText} /> : null}
          </View>
          {o ? <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: F.h, fontSize: 15, color: C.tx }}>{num(o.ent)}</Text> : null}
        </Pressable>
      </View>,
    );
  }
  const d = sel && porDia.get(sel) ? somar(porDia.get(sel)!) : null;
  const feitos = new Set(L.map((r) => r.data));
  // dias já passados sem registro (hoje só entra depois de lançado: o dia ainda está aberto)
  const faltam = dp ? Array.from({ length: ult }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`).filter((k) => k < hoje && !feitos.has(k)) : [];
  return (
    <Card style={{ paddingHorizontal: E.s2 }}>
      <T v="b">{Maiuscula(nomeMes(mes))} dia a dia</T>
      <T v="mut">Pacotes entregues · toque num dia para ver o ganho</T>
      {meta > 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: E.s4 }}><TI n="check" v="mut" cor={C.okText} size={12}>na meta</TI><TI n="abaixo" v="mut" cor={C.errText} size={12}>abaixo da meta</TI></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((x) => <View key={x} style={{ width: '14.285%', alignItems: 'center' }}><T v="mut">{x}</T></View>)}
        {celas}
      </View>
      {d ? <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}>
        <T v="b">{dbr(sel)} · {app.gestor ? brl(d.ger) : brl(d.liq) + ' líquidos'}</T>
        <T v="mut">{plural(d.ent, 'pacote', 'pacotes')} · taxa {pct(d.suc)} · {plural(d.fal, 'insucesso', 'insucessos')}{isFinite(media) ? ` (média ${num(media, 0)}/dia${d.fal > media ? ', acima da média' : ''})` : ''}</T>
        {app.gestor && d.dep === 0 ? null : <T v="mut">Ganho bruto {brl(d.ger)}</T>}
      </View> : null}
      {dp ? (
        <View style={{ gap: E.s2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: E.s2 }}>
            <T v="b" style={{ flex: 1 }}>Dias não trabalhados</T><T v="b">{pct(dp.pct)}</T>
          </View>
          <Barra valor={dp.pct} cor={C.act} />
          <T v="mut">{dp.parados} de {plural(dp.total, 'dia', 'dias')} sem registro{mes === hoje.slice(0, 7) ? ' até hoje' : ''}</T>
          {faltam.length ? <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: lista }} onPress={() => setLista(!lista)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <TI n={lista ? 'chevron_b' : 'avancar'} cor={C.act}>{lista ? 'Esconder as datas' : 'Ver as datas sem registro'}</TI>
            </Pressable>
            {lista ? faltam.map((k) => {
              const trava = app.travado(k, app.eu.id);
              return (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: E.s2, minHeight: 44 }}>
                  <T style={{ flex: 1 }}>{semana(k)}, {dbr(k)}{trava ? ' · bloqueado' : ''}</T>
                  <Botao tipo="sec" titulo={trava ? 'Pedir liberação' : 'Registrar'} onPress={() => nav.ir({ tela: 'registro', data: k, mot: app.eu.id })} />
                </View>
              );
            }) : null}
          </> : null}
        </View>
      ) : null}
    </Card>
  );
}
const cel = { width: '14.285%', aspectRatio: 1, padding: 1.5 } as const;

export function ContribuicaoEmpresas({ L, liq, texto }: { L: Registro[]; liq?: number; texto: string }) {
  const app = useApp(), pe = porEmpresa(L, app.empresas);
  if (!pe.length) return null;
  const tot = pe.reduce((a, o) => a + o.ger, 0), uma = pe.length === 1;
  return (
    <Card>
      <T v="b">Por empresa</T>
      {pe.map((o) => {
        const sh = tot > 0 ? o.ger / tot : 0, mg = o.e.metaGanho;
        const det = uma ? [o.bon ? `bônus ${brl(o.bon)}` : '', mg ? `${pct(o.ger / mg)} da meta de ${brl(mg)}` : ''].filter(Boolean).join(' · ')
          : [`${num(o.ent)} entregues`, plural(o.rotas, 'rota', 'rotas'), `taxa ${pct(o.suc)}`, o.bon ? `bônus ${brl(o.bon)}` : '', mg ? `${pct(o.ger / mg)} da meta de ${brl(mg)}` : ''].filter(Boolean).join(' · ');
        return (
          <View key={o.id} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="b" style={{ flex: 1 }}>{o.nome}</T><T>{brl(o.ger)}</T></View>
            {uma ? null : <><Barra valor={sh} cor={C.ok} /><T v="mut"><T v="b">{pct(sh)}</T> {texto}{liq != null ? ' · ' + brl(liq * sh) : ''}</T></>}
            {det ? <T v="mut">{det}</T> : null}
          </View>
        );
      })}
    </Card>
  );
}

export function DespesasMes({ L }: { L: Registro[] }) {
  const cats: Record<string, number> = {};
  L.forEach((r) => (r.dia.desp || []).forEach((d) => { cats[d.cat] = (cats[d.cat] || 0) + (+d.val || 0); }));
  const l = Object.entries(cats).sort((a, b) => b[1] - a[1]), tot = l.reduce((a, x) => a + x[1], 0);
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="b">Despesas do mês</T>
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Icone n="cadeado" size={12} cor={C.mut} /><T v="mut">só neste aparelho</T></View>
      </View>
      {l.map(([c, v], i) => (
        <View key={c} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="mut">{c} · {pct(v / tot)}</T><T v="b">{brl(v)}</T></View>
          <Barra valor={v / tot} cor={cores()[i % 5]} />
        </View>
      ))}
      {l.length ? <T v="b" style={{ textAlign: 'right' }}>{brl(tot)}</T> : <T v="mut">Sem despesas neste mês. Elas ficam só neste aparelho.</T>}
    </Card>
  );
}
export const horasPorDia = (x: Soma) => (x.dias ? fmtH(x.hr / x.dias) : '—');
