// Blocos das telas Início, Motorista e Empresas, na mesma ordem e com os mesmos textos da versão web
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle } from 'react-native-svg';
import CALC from './calc';
import { useApp } from './store';
import { Abas, Barra, Card, Icone, T, s } from './ui';
import { C, E, F, escuro } from './theme';
import { brl, dbr, num, nomeMes, pct, semana, somaMes, ultimoDia } from './format';
import { fmtH, plural, porEmpresa, porMotorista, somar, type Soma } from './stats';
import type { Registro } from './types';
import { ICONES } from './icones';

export const Maiuscula = (t: string) => t[0].toUpperCase() + t.slice(1);
// série de cores com contraste mínimo de 3:1 sobre a trilha da barra, nos dois temas
const cores = () => (escuro ? ['#7FA6FF', '#18C7D8', '#C5D0E4', '#FF9457', '#35C476'] : ['#1650E0', '#0B7E8C', '#0B1F3A', '#C94509', '#56627A']);

/* comparativo com o mesmo período do mês anterior + projeção, dentro do cartão escuro */
export function Destaque({ rotulo, mes, atual, anteriores, campo = 'ger', extra, anel, children }: {
  rotulo: string; mes: string; atual: Soma; anteriores: Registro[]; campo?: 'ger' | 'liq'; extra?: string; anel?: number; children?: React.ReactNode;
}) {
  const app = useApp(), hoje = app.hoje();
  const pm = somaMes(mes, -1), dia = mes === hoje.slice(0, 7) ? +hoje.slice(8) : ultimoDia(mes), d = Math.min(dia, ultimoDia(pm));
  const lim = `${pm}-${String(d).padStart(2, '0')}`, nm = nomeMes(pm).split(' ')[0];
  const ant = somar(anteriores.filter((r) => r.data.startsWith(pm) && r.data <= lim)), base = ant[campo], v = atual[campo];
  const dif = base > 0 ? (v - base) / base : NaN, p = anel == null ? 0 : Math.min(1, Math.max(0, anel)), circ = 2 * Math.PI * 40;
  return (
    <Card escuro style={{ flexDirection: 'row', alignItems: 'center' }}>
      {anel != null ? (
        <View style={{ width: 88, height: 88, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={88} height={88} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
            <Circle cx="50" cy="50" r="40" fill="none" stroke="#FFFFFF33" strokeWidth="12" />
            <Circle cx="50" cy="50" r="40" fill="none" stroke={C.orange} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${p * circ} ${circ}`} rotation="-90" origin="50, 50" />
          </Svg>
          <Text style={{ fontFamily: F.h, color: C.white, fontSize: 14 }}>{num(p * 100, 0)}%</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, gap: E.s1 }}>
        <T v="mut" cor={C.onDark}>{rotulo}</T>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.h, fontSize: 36, color: C.white }}>{brl(v)}</Text>
        {isFinite(dif) ? <>
          <T v="b" cor={dif >= 0 ? C.cyan : '#FF9457'}>{dif >= 0 ? '↑ +' : '↓ −'}{num(Math.abs(dif) * 100, 2)}% vs mesmo período de {nm}</T>
          <T v="mut" cor={C.onDark}>1 a {d} de {nm}: {brl(base)}</T>
        </> : <T v="mut" cor={C.onDark}>Sem registros de 1 a {d} de {nm} para comparar.</T>}
        {extra ? <T v="mut" cor={C.onDark}>{extra}</T> : null}
        {children}
      </View>
    </Card>
  );
}
// Previsão do mês corrente
export function projecao(L: Registro[], hoje: string, mes: string, meta = 0) {
  if (mes !== hoje.slice(0, 7)) return '';
  const p = CALC.projetarMes(L.map((r) => ({ mot: r.mot, data: r.data, ganho: +r.dia.gan || 0 })), hoje);
  return p == null ? '' : `Projeção do mês ${brl(p)}${meta > 0 ? ' · ' + pct(p / meta) + ' da meta' : ''}`;
}

export type Item = { l: string; v: string; s?: string; cor?: string };
export function Indicadores({ itens }: { itens: Item[] }) {
  return (
    <View style={[s.card, { padding: 0, gap: 0, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' }]}>
      {itens.map((k, i) => (
        <View key={k.l} style={{ width: '50%', flexGrow: 1, padding: E.s4, gap: 2, borderColor: C.line, borderTopWidth: i > 1 ? 1 : 0, borderLeftWidth: i % 2 ? 1 : 0 }}>
          <T v="mut">{k.l}</T><T v="h2" cor={k.cor}>{k.v}</T>{k.s ? <T v="mut">{k.s}</T> : null}
        </View>
      ))}
    </View>
  );
}
export const corSucesso = (suc: number, meta: number) => (!(meta > 0) || !isFinite(suc) ? undefined : suc * 100 >= meta ? C.okText : C.errText);
export const porParada = (x: Soma) => `${num(x.par)} paradas no mês${x.par && x.hrPar ? ` · ${num((x.hrPar * 60) / x.par, 1)} min cada` : ''}`;

export function Insucessos({ L, meta }: { L: Registro[]; meta: number }) {
  const D = L.filter((r) => r.dia.ent + r.dia.fal > 0);
  if (!D.some((r) => r.dia.fal > 0)) return null;
  const tot = (r: Registro) => r.dia.ent + r.dia.fal;
  const pior = D.reduce((a, r) => (r.dia.fal / tot(r) > a.dia.fal / tot(a) ? r : a));
  const na = meta > 0 ? D.filter((r) => (r.dia.ent / tot(r)) * 100 >= meta).length : 0;
  return (
    <Card>
      <T v="b">Onde estão os insucessos</T>
      <T>Pior dia: <T v="b">{semana(pior.data)} {dbr(pior.data)}</T>, {plural(pior.dia.fal, 'insucesso', 'insucessos')} em {num(tot(pior))} pacotes ({pct(pior.dia.ent / tot(pior))} de sucesso).</T>
      {meta > 0 ? <T v="mut">{na} de {plural(D.length, 'dia', 'dias')} na meta de {num(meta, 2)}%</T> : null}
    </Card>
  );
}

export function Evolucao({ L, mes, campo = 'ger' }: { L: Registro[]; mes: string; campo?: 'ger' | 'liq' }) {
  const app = useApp(), hoje = app.hoje();
  const [modo, setModo] = useState<'dia' | 'sem'>('dia');
  const [sel, setSel] = useState<number | null>(null);
  const [larg, setLarg] = useState(0);
  useEffect(() => { AsyncStorage.getItem('evo').then((v) => v === 'sem' && setModo('sem')); }, []);
  useEffect(() => setSel(null), [mes, modo]);
  const ult = ultimoDia(mes), pd = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
  const valor = (a: number, b: number) => somar(L.filter((r) => r.data >= pd(a) && r.data <= pd(b)))[campo];
  const V: { a: number; b: number; v: number }[] = [];
  if (modo === 'dia') for (let n = 1; n <= ult; n++) V.push({ a: n, b: n, v: valor(n, n) });
  else for (let a = 1, n = 1; n <= ult; n++) if (new Date(pd(n) + 'T12:00:00').getDay() === 6 || n === ult) { V.push({ a, b: n, v: valor(a, n) }); a = n + 1; }
  const mx = Math.max(1, ...V.map((x) => x.v)), com = V.filter((x) => x.v > 0);
  const nome = (x: { a: number; b: number }) => (x.a === x.b ? dbr(pd(x.a)) : `${dbr(pd(x.a))} a ${dbr(pd(x.b))}`);
  const melhor = com.length ? com.reduce((a, x) => (x.v > a.v ? x : a)) : null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="b">Evolução</T><T v="mut">{campo === 'liq' ? 'líquido' : 'ganho'} · {nomeMes(mes).split(' ')[0]}</T></View>
      <Abas opcoes={[['dia', 'Diário'], ['sem', 'Semanal']]} valor={modo} onChange={(v) => { setModo(v); AsyncStorage.setItem('evo', v); }} />
      {sel != null && V[sel] ? <T v="b" style={{ textAlign: 'center' }}>{nome(V[sel])} · {brl(V[sel].v)}</T> : <T v="mut" style={{ textAlign: 'center' }}>Toque numa barra para ver o valor</T>}
      <Pressable accessibilityLabel="Gráfico de evolução" onLayout={(e) => setLarg(e.nativeEvent.layout.width)} onPress={(e) => {
        const n = e.nativeEvent as any, px = n.locationX ?? n.offsetX;
        if (!larg || !isFinite(px)) return;
        const i = Math.max(0, Math.min(V.length - 1, Math.floor((px / larg) * V.length)));
        // dia sem valor: pega a barra com valor mais próxima
        const perto = V.map((x, j) => ({ j, v: x.v })).filter((x) => x.v > 0).sort((a, b) => Math.abs(a.j - i) - Math.abs(b.j - i))[0];
        if (perto) setSel(perto.j);
      }} style={{ flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: modo === 'dia' ? 2 : 10 }}>
        {V.map((x, i) => (
          <View key={x.a} pointerEvents="none" style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{ height: x.v > 0 ? Math.max(3, (x.v / mx) * 108) : 0, borderRadius: 3, backgroundColor: i === sel || (hoje >= pd(x.a) && hoje <= pd(x.b)) ? C.btn : C.act, opacity: i === sel ? 1 : 0.75 }} />
          </View>
        ))}
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="m">1</T><T v="m">{Math.ceil(ult / 2)}</T><T v="m">{ult}</T></View>
      {melhor ? <View style={{ gap: 2 }}>
        <T v="mut">{modo === 'dia' ? 'Melhor dia' : 'Melhor semana'} <T v="b">{nome(melhor)}</T> · {brl(melhor.v)}</T>
        <T v="mut">Média {modo === 'dia' ? 'por dia com registro' : 'por semana'} <T v="b">{brl(com.reduce((a, x) => a + x.v, 0) / com.length)}</T></T>
      </View> : null}
    </Card>
  );
}

type Crit = 'taxa' | 'pac' | 'ins';
export function Ranking({ L, tipo = 'mot', emp, onNome }: { L: Registro[]; tipo?: 'mot' | 'emp'; emp?: string; onNome?: (id: string) => void }) {
  const app = useApp(), K = tipo === 'emp' ? 'rank_emp' : 'rank';
  const [crit, setCrit] = useState<Crit>('taxa');
  useEffect(() => { AsyncStorage.getItem(K).then((v) => (v === 'pac' || v === 'ins') && setCrit(v)); }, []);
  const base = (tipo === 'emp' ? porEmpresa(L, app.empresas) : porMotorista(L, app.nome)).filter((o) => o.rotas > 0)
    .map((o) => ({ id: o.id, nome: o.nome, ent: o.ent, fal: o.fal, tx: o.suc }));
  // 1º lugar = melhor desempenho (em Insucessos, quem tem menos)
  const linhas = (crit === 'taxa' ? base.filter((o) => o.ent + o.fal > 0).sort((a, b) => b.tx - a.tx || b.ent - a.ent)
    : crit === 'pac' ? base.sort((a, b) => b.ent - a.ent) : base.sort((a, b) => a.fal - b.fal || b.ent - a.ent)).slice(0, 5);
  const mx = Math.max(1, ...linhas.map((o) => (crit === 'pac' ? o.ent : o.fal)));
  const titulo = tipo === 'emp' ? 'Ranking de empresas' : 'Ranking de motoristas';
  return (
    <Card>
      <T v="b">{titulo}</T>
      <Abas opcoes={[['taxa', 'Taxa'], ['pac', 'Pacotes'], ['ins', 'Insucessos']]} valor={crit} onChange={(v) => { setCrit(v); AsyncStorage.setItem(K, v); }} />
      {linhas.map((o, i) => (
        <Pressable key={o.id} disabled={!onNome} onPress={() => onNome?.(o.id)} style={{ gap: 6, paddingVertical: E.s1, minHeight: onNome ? 44 : undefined, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="b" style={{ flex: 1 }} cor={onNome ? C.act : undefined}>{i + 1}. {o.nome}</T>
            <T v="b">{crit === 'taxa' ? pct(o.tx) : num(crit === 'pac' ? o.ent : o.fal)}</T>
          </View>
          <Barra valor={crit === 'taxa' ? o.tx : (crit === 'pac' ? o.ent : o.fal) / mx} cor={cores()[i]} />
        </Pressable>
      ))}
      {linhas.length ? <T v="mut">Top 5{onNome ? ' · toque no nome para ver o desempenho' : ''}</T> : <T v="mut">Sem registros neste mês.</T>}
    </Card>
  );
}

// um quadrado por dia com os pacotes; verde = taxa na meta, vermelho = abaixo; tracejado = ainda não chegou
export function Calendario({ L, mes, meta }: { L: Registro[]; mes: string; meta: number }) {
  const app = useApp(), hoje = app.hoje();
  const [sel, setSel] = useState('');
  useEffect(() => setSel(''), [mes]);
  if (!L.length) return null;
  const ult = ultimoDia(mes), ini = new Date(mes + '-01T12:00:00').getDay();
  const porDia = new Map<string, Registro[]>();
  L.forEach((r) => porDia.set(r.data, [...(porDia.get(r.data) || []), r]));
  const media = porDia.size > 1 ? [...porDia.values()].reduce((a, x) => a + somar(x).fal, 0) / porDia.size : Infinity;
  const celas: React.ReactNode[] = Array.from({ length: ini }, (_, i) => <View key={'v' + i} style={cel} />);
  for (let n = 1; n <= ult; n++) {
    const k = `${mes}-${String(n).padStart(2, '0')}`, x = porDia.get(k), o = x ? somar(x) : null;
    const fora = !!o && o.fal > media;
    const ruim = o && meta > 0 && isFinite(o.suc) && o.suc * 100 < meta, bom = o && meta > 0 && !ruim && isFinite(o.suc);
    celas.push(
      <View key={k} style={cel}>
        <Pressable disabled={!o} accessibilityLabel={o ? `${dbr(k)}: ${o.ent} pacotes` : `${dbr(k)}: sem registro`} onPress={() => setSel(sel === k ? '' : k)}
          style={{
            flex: 1, borderRadius: 8, padding: 3, justifyContent: 'space-between', borderWidth: k === hoje || k === sel || fora ? 2 : 1,
            borderColor: k === hoje ? C.tx : k === sel ? C.act : fora ? C.err : C.line,
            borderStyle: !o && k > hoje ? 'dashed' : 'solid', backgroundColor: bom ? C.okBg : ruim ? C.errBg : o ? C.seg : 'transparent',
          }}>
          <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.t, fontSize: 11, color: C.mut }}>{n}</Text>
          {o ? <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: F.h, fontSize: 15, color: C.tx }}>{num(o.ent)}</Text> : null}
        </Pressable>
      </View>,
    );
  }
  const d = sel && porDia.get(sel) ? somar(porDia.get(sel)!) : null;
  return (
    <Card style={{ paddingHorizontal: E.s3 }}>
      <T v="b">{Maiuscula(nomeMes(mes))} dia a dia</T>
      <T v="mut">Pacotes entregues{meta > 0 ? ' · verde = na meta' : ''} · toque num dia para ver o ganho</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((x) => <View key={x} style={{ width: '14.285%', alignItems: 'center' }}><T v="mut">{x}</T></View>)}
        {celas}
      </View>
      {d ? <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}>
        <T v="b">{dbr(sel)} · {app.gestor ? brl(d.ger) : brl(d.liq) + ' líquidos'}</T>
        <T v="mut">{plural(d.ent, 'pacote', 'pacotes')} · taxa {pct(d.suc)} · {plural(d.fal, 'insucesso', 'insucessos')}{isFinite(media) ? ` (média ${num(media, 0)}/dia${d.fal > media ? ', acima da média' : ''})` : ''}</T>
        {app.gestor && d.dep === 0 ? null : <T v="mut">Ganho bruto {brl(d.ger)}</T>}
      </View> : null}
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

export function DestaquesMes({ L }: { L: Registro[] }) {
  if (!L.length) return null;
  const tx = (r: Registro) => r.dia.ent / (r.dia.ent + r.dia.fal || 1);
  const com = L.filter((r) => r.dia.ent + r.dia.fal > 0);
  const mt = (com.length ? com : L).reduce((a, r) => (tx(r) > tx(a) ? r : a));
  const vol = L.reduce((a, r) => (r.dia.ent > a.dia.ent ? r : a)), mi = L.reduce((a, r) => (r.dia.fal < a.dia.fal ? r : a));
  const item = (n: keyof typeof ICONES, cor: string, l: string, r: Registro, v: string) => (
    <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: E.s3, paddingVertical: E.s2 }}>
      <Icone n={n} cor={cor} />
      <View style={{ flex: 1 }}><T v="b">{l}</T><T v="mut">{dbr(r.data)}</T></View>
      <T v="b" cor={cor}>{v}</T>
    </View>
  );
  return (
    <Card>
      <T v="b">Destaques do mês</T>
      {item('acima', C.okText, 'Maior taxa de sucesso em um dia', mt, pct(tx(mt)))}
      {item('caixa', C.act, 'Maior volume entregue em um dia', vol, plural(vol.dia.ent, 'pacote', 'pacotes'))}
      {item('certo', C.okText, 'Menor volume de insucesso em um dia', mi, plural(mi.dia.fal, 'insucesso', 'insucessos'))}
    </Card>
  );
}

export function ComparacaoEquipe({ L, id }: { L: Registro[]; id: string }) {
  const app = useApp();
  const T2 = porMotorista(L, app.nome).filter((m) => m.ent + m.fal > 0), eu = T2.find((m) => m.id === id);
  if (!eu || T2.length < 2) return null;
  const M: [string, (o: NonNullable<typeof eu>) => number, (v: number) => string][] = [
    ['Taxa de sucesso', (o) => o.suc, pct], ['Pacotes por dia', (o) => (o.dias ? o.ent / o.dias : NaN), (v) => num(v)], ['Ganho por hora', (o) => (o.hr ? o.ger / o.hr : NaN), brl]];
  return (
    <Card>
      <T v="b">Comparação com a equipe</T>
      <T v="mut">Média dos motoristas com registro no mês</T>
      {M.map(([l, f, fm]) => {
        const vals = T2.map(f).filter((v) => !isNaN(v)), v = f(eu);
        if (isNaN(v)) return null;
        const med = vals.reduce((a, b) => a + b, 0) / vals.length, dp = med > 0 ? (v - med) / med : NaN;
        return (
          <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><T v="b">{l}</T><T v="mut">equipe {fm(med)} · {vals.filter((x) => x > v).length + 1}º de {vals.length}</T></View>
            <View style={{ alignItems: 'flex-end' }}><T v="b">{fm(v)}</T>{isNaN(dp) ? null : <T v="mut" cor={dp >= 0 ? C.okText : C.errText}>{dp >= 0 ? '↑' : '↓'} {num(Math.abs(dp) * 100, 2)}%</T>}</View>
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
