// Análises do gestor, com os mesmos títulos e contas da versão web (web/public/js/analises.js e desktop.js)
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Circle, Rect, Text as SText } from 'react-native-svg';
import { useApp } from './store';
import { useLembrado } from './lembrar';
import { Abas, Barra, Botao, Card, Icone, Selo, T, TI } from './ui';
import { csv } from './csv';
import { compartilharTexto } from './arquivos';
import CALC from './calc';
import { C, E, F, escuro } from './theme';
import { brl, dataBR, dbr, diaDoInstante, nomeMes, num, pct, semana, somaMes, ultimoDia } from './format';
import { fmtH, plural, porEmpresa, porMotorista, recorte, somar, type Soma } from './stats';
import type { Registro } from './types';

const cores = () => (escuro ? ['#7FA6FF', '#18C7D8', '#C5D0E4', '#FF9457', '#35C476'] : ['#1650E0', '#0B7E8C', '#0B1F3A', '#C94509', '#56627A']);
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const dow = (k: string) => new Date(k + 'T12:00:00').getDay();
const tom = (ok: boolean | null) => (ok === null ? undefined : ok ? C.okText : C.errText);

/* ---------- Ganho por dia e taxa de sucesso: barras (ganho) + linha (taxa) + meta tracejada ---------- */
export function GanhoTaxa({ L, mes, meta }: { L: Registro[]; mes: string; meta: number }) {
  const app = useApp(), hoje = app.hoje(), atual = mes === hoje.slice(0, 7);
  const [modo, setModo] = useLembrado<'dia' | 'sem'>('gt.modo', 'dia');
  const [zoom, setZoom] = useLembrado<string>('gt.zoom', 'm');
  const [sel, setSel] = useState<number | null>(null);
  const [larg, setLarg] = useState(288);
  const ult = ultimoDia(mes), pd = (n: number) => `${mes}-${String(n).padStart(2, '0')}`, dia = modo === 'dia';
  const z = dia && atual && zoom !== 'm' ? +zoom : 0, hd = +hoje.slice(8);
  const z0 = z ? Math.max(1, Math.min(ult, hd) - z + 1) : 1, z1 = z ? Math.min(ult, hd) : ult;
  const V: { a: number; b: number; t: string; v: number; tx: number }[] = [];
  const add = (a: number, b: number, t: string) => {
    const c = somar(L.filter((r) => r.data >= pd(a) && r.data <= pd(b)));
    V.push({ a, b, t, v: c.ger, tx: c.ent + c.fal ? c.ent / (c.ent + c.fal) : NaN });
  };
  if (dia) for (let n = z0; n <= z1; n++) add(n, n, String(n));
  else for (let a = 1, n = 1; n <= ult; n++) if (dow(pd(n)) === 6 || n === ult) { add(a, n, a === n ? String(a) : `${a}–${n}`); a = n + 1; }
  const mx0 = Math.max(1, ...V.map((x) => x.v));
  const pas = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000].find((p) => mx0 / p <= 4) || 50000, mx = Math.ceil(mx0 / pas) * pas;
  const tv = V.map((x) => x.tx * 100).filter((x) => !isNaN(x)); if (meta > 0) tv.push(meta);
  const need = 100 - (tv.length ? Math.min(...tv) : 80), R0 = [20, 40, 60, 80, 100].find((r) => r >= need + 2) || 100, lo = 100 - R0;
  const W = larg, H = 190, Le = 44, Ri = 36, Tp = 12, Bt = 24, ph = H - Tp - Bt, pw = Math.max(40, W - Le - Ri), st = pw / V.length;
  const ym = (t: number) => Tp + ph - ((t - lo) / R0) * ph, k = (n: number) => (n >= 1000 ? num(n / 1000, 1) + ' mil' : num(n, 0));
  const fut = (x: { a: number }) => atual && pd(x.a) > hoje;
  const pts = V.map((x, i) => (!fut(x) && !isNaN(x.tx) ? { i, x: Le + st * i + st / 2, y: ym(x.tx * 100), tx: x.tx } : null)).filter(Boolean) as { i: number; x: number; y: number; tx: number }[];
  const nome = (x: { a: number; b: number }) => (x.a === x.b ? dbr(pd(x.a)) : `${dbr(pd(x.a))} a ${dbr(pd(x.b))}`);
  const grade = C.line, rotulo = C.mut, linha = C.tx, barra = C.act;
  const D = V.filter((x) => x.v > 0 && !fut(x));
  const nTick = Math.max(1, Math.ceil(V.length / Math.max(1, Math.floor(pw / 26))));
  return (
    <Card>
      <T v="b">Ganho por dia e taxa de sucesso</T>
      <View style={{ flexDirection: 'row', gap: E.s4, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: barra }} /><T v="mut">Ganho (R$)</T></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 16, height: 3, borderRadius: 2, backgroundColor: linha }} /><T v="mut">Taxa (%)</T></View>
      </View>
      {dia && atual ? <Abas opcoes={[['m', 'Mês'], ['14', '14 dias'], ['7', '7 dias']]} valor={zoom} onChange={(v) => { setZoom(v); setSel(null); }} /> : null}
      <Abas opcoes={[['dia', 'Diário'], ['sem', 'Semanal']]} valor={modo} onChange={(v) => { setModo(v); setSel(null); }} />
      {sel != null && V[sel] ? <T v="b" style={{ textAlign: 'center' }}>{nome(V[sel])} · {brl(V[sel].v)}{isNaN(V[sel].tx) ? '' : ' · taxa ' + pct(V[sel].tx)}</T>
        : <T v="mut" style={{ textAlign: 'center' }}>Toque numa barra para ver os valores</T>}
      <Pressable accessibilityLabel={`Ganho por dia e taxa de sucesso${meta > 0 ? '; meta ' + num(meta, 2) + '%' : ''}; toque numa barra para ver os valores`}
        onLayout={(e) => setLarg(Math.round(e.nativeEvent.layout.width))}
        onPress={(e) => {
          const n = e.nativeEvent as any, px = n.locationX ?? n.offsetX;
          if (!isFinite(px)) return;
          const i = Math.max(0, Math.min(V.length - 1, Math.floor((px - Le) / st)));
          const perto = V.map((x, j) => ({ j, ok: !fut(x) && (x.v > 0 || !isNaN(x.tx)) })).filter((x) => x.ok).sort((a, b) => Math.abs(a.j - i) - Math.abs(b.j - i))[0];
          if (perto) setSel(perto.j);
        }}>
        <Svg width={W} height={H}>
          {[0, 1, 2, 3, 4].map((i) => {
            const y = Tp + ph - (ph * i) / 4;
            return (
              <React.Fragment key={i}>
                <Line x1={Le} x2={W - Ri} y1={y} y2={y} stroke={grade} strokeWidth={1} />
                <SText x={Le - 6} y={y + 4} fontSize={11} fill={rotulo} textAnchor="end" fontFamily={F.t}>{k((mx * i) / 4)}</SText>
                <SText x={W - Ri + 6} y={y + 4} fontSize={11} fill={rotulo} fontFamily={F.t}>{num(lo + (R0 * i) / 4, 0)}%</SText>
              </React.Fragment>
            );
          })}
          {V.map((x, i) => {
            const h = (x.v / mx) * ph, cx = Le + st * i + st / 2, bw = dia ? Math.max(3, st - (V.length > 20 ? 3 : 6)) : Math.min(40, st - 12);
            const on = hoje >= pd(x.a) && hoje <= pd(x.b);
            return (
              <React.Fragment key={x.a}>
                {!fut(x) && x.v > 0 ? <Rect x={cx - bw / 2} y={Tp + ph - h} width={bw} height={Math.max(2, h)} rx={dia ? 2 : 5} fill={i === sel || on ? C.btn : barra} opacity={sel != null && i !== sel ? 0.55 : 1} /> : null}
                {i % nTick === 0 || i === V.length - 1 ? <SText x={cx} y={H - 8} fontSize={11} fill={on ? C.tx : rotulo} fontFamily={on ? F.tb : F.t} textAnchor="middle">{x.t}</SText> : null}
              </React.Fragment>
            );
          })}
          {meta > 0 && meta >= lo ? <>
            <Line x1={Le} x2={W - Ri} y1={ym(meta)} y2={ym(meta)} stroke={C.tx} strokeWidth={1.4} strokeDasharray="5 5" />
            <SText x={W - Ri - 4} y={ym(meta) - 5} fontSize={11} fontFamily={F.tb} fill={C.tx} textAnchor="end">meta {num(meta, 2)}%</SText>
          </> : null}
          {pts.slice(1).map((p, j) => <Line key={j} x1={pts[j].x} y1={pts[j].y} x2={p.x} y2={p.y} stroke={linha} strokeWidth={2.2} strokeLinecap="round" />)}
          {pts.map((p) => <Circle key={p.i} cx={p.x} cy={p.y} r={dia && V.length > 20 ? 3 : 4.5} fill={C.card} stroke={meta > 0 ? (p.tx * 100 >= meta ? C.okText : C.errText) : C.tx} strokeWidth={2.2} />)}
        </Svg>
      </Pressable>
      {D.length ? <T v="mut">Média {dia ? 'por dia com registro' : 'por semana'} <T v="b">{brl(D.reduce((a, x) => a + x.v, 0) / D.length)}</T></T> : null}
      <T v="mut">{meta > 0 ? 'Contorno verde = taxa na meta, vermelho = abaixo. ' : ''}Linha tracejada = meta de sucesso.</T>
    </Card>
  );
}

/* ---------- Por dia da semana ---------- */
export function PorDiaSemana({ L, meta }: { L: Registro[]; meta: number }) {
  const B = SEM.map(() => ({ dias: new Set<string>(), ent: 0, fal: 0, ger: 0 }));
  L.forEach((r) => { const b = B[dow(r.data)], c = somar([r]); b.dias.add(r.data); b.ent += c.ent; b.fal += c.fal; b.ger += c.ger; });
  const S = B.map((b, i) => ({ n: SEM[i], d: b.dias.size, mg: b.dias.size ? b.ger / b.dias.size : NaN, tx: b.ent + b.fal ? b.ent / (b.ent + b.fal) : NaN })).filter((x) => x.d);
  const mx = Math.max(1, ...S.map((x) => x.mg)), best = S.reduce<typeof S[number] | null>((a, x) => (!a || x.mg > a.mg ? x : a), null);
  return (
    <Card>
      <T v="b">Por dia da semana</T>
      <T v="mut">Ganho médio por dia trabalhado{best ? ' · melhor: ' + best.n : ''}</T>
      {S.map((x) => (
        <View key={x.n} accessible accessibilityLabel={`${x.n}: ganho médio ${brl(x.mg)} em ${plural(x.d, 'dia', 'dias')}, taxa ${pct(x.tx)}${meta > 0 && isFinite(x.tx) ? (x.tx * 100 >= meta ? ', na meta' : ', abaixo da meta') : ''}`} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
            <T v="b" style={{ width: 36 }}>{x.n}</T>
            <T v="b" style={{ flex: 1 }}>{brl(x.mg)}</T>
            <T v="b" cor={meta > 0 ? tom(x.tx * 100 >= meta) : undefined}>{pct(x.tx)}{meta > 0 && isFinite(x.tx) ? (x.tx * 100 >= meta ? ' · na meta' : ' · abaixo') : ''}</T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
            <View style={{ width: 36 }} />
            <View style={{ flex: 1 }}><Barra valor={x.mg / mx} cor={best && x === best ? C.ok : C.act} /></View>
            <T v="mut">{plural(x.d, 'dia', 'dias')}</T>
          </View>
        </View>
      ))}
      {!S.length ? <T v="mut">Sem lançamentos neste mês.</T> : null}
    </Card>
  );
}

/* ---------- Quinzenas do mês ---------- */
// quando a quinzena deve ser paga, pelas datas de cada empresa. Em atraso, o gestor vê em destaque
export function Previsto({ mot, mes, q }: { mot: string; mes: string; q: 1 | 2 }) {
  const app = useApp(), p = CALC.previsaoPagamento(app.registros.filter((r) => r.mot === mot), { mes, q }, [...app.empresas, ...(app.boot?.pgEmps || [])], app.hoje(), !app.gestor);
  return p.txt ? <T v={p.atraso && app.gestor ? 'b' : 'mut'} cor={p.atraso && app.gestor ? C.errText : undefined} style={{ fontSize: 13 }}>{p.txt}</T> : null;
}
// situação do pagamento de uma quinzena de um motorista: null quando não há o que mostrar
export function statusQuinzena(app: ReturnType<typeof useApp>, mot: string, mes: string, q: 1 | 2, temDias: boolean): { txt: string; ok: boolean } | null {
  const p = app.pagamentos.find((x) => x.mot === mot && x.mes === mes && x.q === q);
  if (p) { const d = diaDoInstante(p.em); return { txt: d ? `Quinzena paga em ${d}` : 'Quinzena paga', ok: true }; }
  return temDias ? { txt: app.gestor ? 'A pagar' : 'A receber', ok: false } : null;
}
export function Quinzenas({ L, meta = 0, mes, mot, liquido }: { L: Registro[]; meta?: number; mes?: string; mot?: string; liquido?: boolean }) {
  const app = useApp();
  const Q: Registro[][] = [[], []];
  L.forEach((r) => Q[+r.data.slice(8) <= 15 ? 0 : 1].push(r));
  const R = Q.map((l) => { const c = somar(l), dias = new Set(l.map((r) => r.data)).size; return { c, dias, mg: dias ? (liquido ? c.liq : c.ger) / dias : NaN }; });
  const dl = (a: number, b: number) => (isNaN(a) || isNaN(b) || !b ? '—' : num(Math.abs((a - b) / b) * 100, 2) + '%');
  const cl = R[1].dias && R[0].dias ? (R[1].mg >= R[0].mg ? C.okText : C.errText) : undefined;
  const lin = (t: string, f: (r: typeof R[number]) => string, forte?: boolean) => (
    <View key={t} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingVertical: E.s2, gap: 2 }}>
      <T v="mut">{t}</T>
      <View style={{ flexDirection: 'row', gap: E.s2 }}>
        {R.map((r, i) => <View key={i} style={{ flex: 1 }}><T v={forte ? 'h2' : 'b'}>{f(r)}</T></View>)}
      </View>
    </View>
  );
  return (
    <Card>
      <T v="b">Quinzenas do mês</T>
      <View style={{ flexDirection: 'row', gap: E.s2 }}>
        <T v="mut" style={{ flex: 1 }}>1ª (dia 1 a 15)</T>
        <T v="mut" style={{ flex: 1 }}>2ª (dia 16 em diante)</T>
      </View>
      {mot && mes ? (
        <View style={{ flexDirection: 'row', gap: E.s2 }}>
          {R.map((r, i) => {
            const st = statusQuinzena(app, mot, mes, (i + 1) as 1 | 2, r.dias > 0);
            return (
              <View key={i} style={{ flex: 1, alignItems: 'flex-start' }}>
                {st ? <View accessible accessibilityLabel={`${i + 1}ª quinzena: ${st.txt}`} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: st.ok ? C.okBg : C.warnBg }}>
                  <TI n={st.ok ? 'check' : null} size={12} cor={st.ok ? C.okText : C.warnText} style={{ fontSize: 12 }}>{st.txt}</TI>
                </View> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      <View>
        {lin(liquido ? 'Ganho líquido' : 'Ganho bruto', (r) => brl(liquido ? r.c.liq : r.c.ger), true)}
        {lin('Pacotes entregues', (r) => num(r.c.ent))}
        {lin('Taxa de sucesso', (r) => (r.c.ent + r.c.fal ? pct(r.c.suc) + (meta > 0 ? (r.c.suc * 100 >= meta ? ' · na meta' : ' · abaixo da meta') : '') : '—'))}
        {lin('Dias com registro', (r) => String(r.dias))}
        {lin('Ganho por dia', (r) => (r.dias ? brl(r.mg) : '—'))}
        <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s2, gap: E.s2 }}>
          <T style={{ flex: 1 }}>2ª sobre a 1ª (ganho por dia)</T>
          <TI n={cl ? (R[1].mg >= R[0].mg ? 'acima' : 'abaixo') : null} cor={cl}>{dl(R[1].mg, R[0].mg)}</TI>
        </View>
      </View>
    </Card>
  );
}

/* ---------- Últimos 6 meses: ganho (barras) e taxa de sucesso por mês, lado a lado ---------- */
export function UltimosMeses({ emp, mot, liquido, meta = 0 }: { emp?: string; mot?: string; liquido?: boolean; meta?: number }) {
  const app = useApp(), atual = app.hoje().slice(0, 7);
  const meses = [5, 4, 3, 2, 1, 0].map((i) => somaMes(atual, -i));
  useEffect(() => { meses.forEach((m) => app.garantirMes(m)); }, [atual, app.boot]);
  const est = meses.map((m) => ({ m, ...app.mesEstado(m) }));
  const erros = est.filter((e) => e.estado === 'erro'), carregando = est.some((e) => e.estado === 'carregando');
  const rot = liquido ? 'líquido' : 'bruto';
  const titulo = <T v="b">Últimos 6 meses</T>;
  if (erros.length) return (
    <Card accessibilityRole="alert" style={{ borderColor: C.err }}>
      {titulo}
      <T v="b">Não foi possível carregar {erros.length === 1 ? nomeMes(erros[0].m) : plural(erros.length, 'mês', 'meses')}</T>
      <T v="mut">{erros[0].erro}</T>
      <Botao titulo="Tentar de novo" onPress={() => { erros.forEach((e) => app.garantirMes(e.m, true)); }} />
    </Card>
  );
  if (carregando) return (
    <Card>
      {titulo}
      <View accessibilityLabel="Carregando os últimos 6 meses" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: E.s2, height: 110 }}>
        {[40, 70, 55, 90, 65, 80].map((h, i) => <View key={i} style={{ flex: 1, height: h, borderRadius: 6, backgroundColor: C.track, opacity: 0.7 }} />)}
      </View>
    </Card>
  );
  const base = recorte(mot ? app.registros.filter((r) => r.mot === mot) : app.registros, emp);
  const D = meses.map((m) => {
    const x = somar(base.filter((r) => r.data.startsWith(m)));
    return { m, v: liquido ? x.liq : x.ger, suc: x.suc, tem: x.dias > 0, parcial: m === atual, abr: nomeMes(m).slice(0, 3), ano: m.slice(2, 4) };
  });
  const mx = Math.max(1, ...D.map((d) => d.v)), AL = 100;
  const k = (n: number) => (Math.abs(n) >= 1000 ? num(n / 1000, 1) + ' mil' : num(n, 0));
  const na = (d: typeof D[number]) => (meta > 0 && isFinite(d.suc) ? (d.suc * 100 >= meta ? ', na meta' : ', abaixo da meta') : '');
  const resumo = D.map((d) => (d.tem ? `${nomeMes(d.m)}${d.parcial ? ' (parcial)' : ''}: ganho ${rot} ${brl(d.v)}, taxa de sucesso ${isFinite(d.suc) ? pct(d.suc) : 'sem pacotes'}${na(d)}` : `${nomeMes(d.m)}${d.parcial ? ' (parcial)' : ''}: sem registros`)).join('. ');
  return (
    <Card>
      {titulo}
      <T v="mut">Barras: ganho {rot} do mês. Abaixo de cada mês: taxa de sucesso.</T>
      <View accessible accessibilityRole="image" accessibilityLabel={`Últimos 6 meses. ${resumo}.`} style={{ gap: E.s1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: E.s2, height: AL + 18 }}>
          {D.map((d) => (
            <View key={d.m} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: F.t, fontSize: 11, color: C.mut }}>{d.tem ? k(d.v) : '—'}</Text>
              <View style={{ width: '72%', height: d.tem ? Math.max(3, (Math.max(0, d.v) / mx) * AL) : 0, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: C.act, opacity: d.parcial ? 0.55 : 1 }} />
            </View>
          ))}
        </View>
        <View style={{ height: 1, backgroundColor: C.line }} />
        <View style={{ flexDirection: 'row', gap: E.s2 }}>
          {D.map((d) => (
            <View key={d.m} style={{ flex: 1, alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: d.parcial ? F.tb : F.t, fontSize: 11, color: d.parcial ? C.tx : C.mut }}>{d.abr}/{d.ano}</Text>
              {d.parcial ? <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontFamily: F.tm, fontSize: 10, color: C.mut }}>parcial</Text> : null}
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.tb, fontSize: 12, color: d.tem && isFinite(d.suc) && meta > 0 ? (d.suc * 100 >= meta ? C.okText : C.errText) : C.tx }}>{d.tem && isFinite(d.suc) ? num(d.suc * 100, 1) + '%' : '—'}</Text>
            </View>
          ))}
        </View>
      </View>
      <T v="mut">{nomeMes(atual)} é parcial: ainda está em andamento.{meta > 0 ? ` Taxa em verde = na meta (${num(meta, 2)}%), em vermelho = abaixo.` : ''}</T>
    </Card>
  );
}

/* ---------- Rentabilidade por empresa (só com 2 ou mais empresas) ---------- */
export function Rentabilidade({ L }: { L: Registro[] }) {
  const app = useApp(), pe = porEmpresa(L, app.empresas);
  if (pe.length < 2) return null;
  const f = (v: number) => (isNaN(v) ? '—' : brl(v));
  return (
    <Card>
      <T v="b">Rentabilidade por empresa</T>
      <T v="mut">O que cada empresa paga pelo tempo e pela rota</T>
      {pe.map((o, i) => {
        const mt = +o.e.metaSuc || 0, ok = mt > 0 && isFinite(o.suc) ? o.suc * 100 >= mt : null;
        return (
          <View key={o.id} style={{ gap: E.s2, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? E.s3 : 0 }}>
            <T v="b" style={{ fontSize: 17 }}>{o.nome}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s2 }}>
              {([['Ganho por hora', f(o.rh), undefined], ['Ganho por parada', f(o.rpar), undefined], ['Pacotes por hora', isNaN(o.pph) ? '—' : num(o.pph), undefined],
                ['Taxa', pct(o.suc) + (ok === false ? ' · abaixo' : ''), tom(ok)]] as const).map(([l, v, c]) => (
                <View key={l} style={{ width: '50%' }}><T v="mut">{l}</T><T v="b" cor={c}>{v}</T></View>
              ))}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/* ---------- Taxa de sucesso nas últimas 4 semanas (por motorista) ---------- */
export function Tendencia({ mes, emp, mot, titulo }: { mes: string; emp?: string; mot?: string; titulo?: string }) {
  const app = useApp(), hoje = app.hoje();
  const fim = mes === hoje.slice(0, 7) ? hoje : `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}`;
  const dd = (k: string, n: number) => new Date(Date.parse(k + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const W = [3, 2, 1, 0].map((i) => [dd(fim, -i * 7 - 6), dd(fim, -i * 7)] as const);
  const ids = mot ? [mot] : [...new Set(app.registros.map((r) => r.mot))];
  const T2 = ids.map((id) => {
    const C2 = W.map(([a, b]) => { const l = recorte(app.registros.filter((r) => r.mot === id && r.data >= a && r.data <= b), emp); return l.length ? somar(l) : null; });
    return { id, nome: app.nome(id), C2 };
  }).filter((r) => r.C2.some(Boolean)).sort((a, b) => a.nome.localeCompare(b.nome));
  if (!T2.length) return null;
  return (
    <Card>
      <T v="b">{titulo || 'Taxa de sucesso nas últimas 4 semanas'}</T>
      <T v="mut">Janelas de 7 dias, da mais antiga para a mais recente</T>
      {T2.map((r, n) => {
        const v = r.C2.map((c: Soma | null) => (c && c.ent + c.fal ? c.suc : NaN)), ok = v.filter((x) => !isNaN(x)), d = ok.length > 1 ? (ok[ok.length - 1] - ok[0]) * 100 : NaN;
        return (
          <View key={r.id} style={{ gap: E.s2, borderTopWidth: n ? 1 : 0, borderTopColor: C.line, paddingTop: n ? E.s3 : 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: E.s2 }}>
              <T v="b" style={{ flex: 1, fontSize: 17 }}>{r.nome}</T>
              <T v="mut">Variação</T>
              <TI n={isNaN(d) ? null : d >= 0 ? 'acima' : 'abaixo'} cor={isNaN(d) ? undefined : d >= 0 ? C.okText : C.errText}>{isNaN(d) ? '—' : num(Math.abs(d), 2) + ' pp'}</TI>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {v.map((x, i) => (
                <View key={i} style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.t, fontSize: 11, color: C.mut }}>{dbr(W[i][0])}</Text>
                  <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.t, fontSize: 11, color: C.mut }}>a {dbr(W[i][1])}</Text>
                  <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.tb, fontSize: 14, color: C.tx }}>{isNaN(x) ? '—' : pct(x)}</Text>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/* ---------- Comparação (equipe ou empresas) ---------- */
type Alvo = { id: string; nome: string; suc: number; ent: number; dias: number; ger: number; hr: number };
export function Comparacao({ titulo, sub, itens, id, media = 'média' }: { titulo: string; sub: string; itens: Alvo[]; id: string; media?: string }) {
  const T2 = itens.filter((m) => !isNaN(m.suc)), eu = T2.find((m) => m.id === id);
  if (!eu || T2.length < 2) return null;
  const M: [string, (o: Alvo) => number, (v: number) => string][] = [
    ['Taxa de sucesso', (o) => o.suc, pct], ['Pacotes por dia', (o) => (o.dias ? o.ent / o.dias : NaN), (v) => num(v)], ['Ganho por hora', (o) => (o.hr ? o.ger / o.hr : NaN), brl]];
  return (
    <Card>
      <T v="b">{titulo}</T>
      <T v="mut">{sub}</T>
      {M.map(([l, f, fm]) => {
        const vals = T2.map(f).filter((v) => !isNaN(v)), v = f(eu);
        if (isNaN(v)) return null;
        const med = vals.reduce((a, b) => a + b, 0) / vals.length, dp = med > 0 ? (v - med) / med : NaN;
        return (
          <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><T v="b">{l}</T><T v="mut">{media} {fm(med)} · {vals.filter((x) => x > v).length + 1}º de {vals.length}</T></View>
            <View style={{ alignItems: 'flex-end' }}><T v="b">{fm(v)}</T>{isNaN(dp) ? null : <TI n={dp >= 0 ? 'acima' : 'abaixo'} v="mut" size={12} cor={dp >= 0 ? C.okText : C.errText}>{num(Math.abs(dp) * 100, 2)}%</TI>}</View>
          </View>
        );
      })}
    </Card>
  );
}
export function ComparacaoEmpresas({ L, id }: { L: Registro[]; id: string }) {
  const app = useApp();
  const itens = porEmpresa(L, app.empresas).filter((o) => o.ent + o.fal > 0).map((o) => ({ id: o.id, nome: o.nome, suc: o.suc, ent: o.ent, dias: o.dias, ger: o.ger, hr: o.hr }));
  return <Comparacao titulo="Comparação com as outras empresas" sub="Média das empresas com registro no mês" itens={itens} id={id} />;
}

/* ---------- Por motorista (participação no ganho da empresa) ---------- */
export function PorMotorista({ L }: { L: Registro[] }) {
  const app = useApp(), pm = porMotorista(L, app.nome).filter((o) => o.rotas > 0);
  if (!pm.length) return null;
  const tot = pm.reduce((a, o) => a + o.ger, 0) || 1, cs = cores();
  return (
    <Card>
      <T v="b">Por motorista</T>
      <View accessibilityRole="image" accessibilityLabel={pm.map((o) => `${o.nome} ${num((o.ger / tot) * 100, 2)}%`).join(', ')} style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: C.track }}>
        {pm.map((o, i) => <View key={o.id} style={{ flex: Math.max(0.0001, o.ger / tot), backgroundColor: cs[i % 5] }} />)}
      </View>
      {pm.map((o, i) => (
        <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
          <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: cs[i % 5] }} />
          <T v="b" style={{ flex: 1 }}>{o.nome}</T>
          <T v="b">{brl(o.ger)} · {num((o.ger / tot) * 100, 2)}%</T>
        </View>
      ))}
    </Card>
  );
}

/* ---------- Cartão de um dia (Dias e Registros do mês): mesmas informações em todas as telas ---------- */
// dia fora do padrão que o gestor ainda não conferiu
export const SeloConferir = ({ motivos }: { motivos: string[] }) => (
  <View accessible accessibilityLabel={`Conferir: ${motivos.join('; ')}`} style={{ gap: 2 }}>
    <Selo n="alerta">Conferir</Selo>
    <T v="mut">{motivos.join(' · ')}</T>
  </View>
);
export function CartaoDia({ r, onPress, motorista, empresas, bloqueado, liquido, pedido, conferir }: {
  conferir?: string[];
  r: Registro; onPress: () => void; motorista?: string; empresas?: string; bloqueado?: boolean; liquido?: boolean; pedido?: boolean;
}) {
  const d = r.dia, t = d.ent + d.fal, bon = d.bon + d.bex, ganho = liquido ? d.gan - (d.dep || 0) : d.gan;
  // quatro números por linha; com letra grande, tela estreita, paradas ou bônus, três
  const { fontScale, width } = useWindowDimensions(), larg = fontScale > 1.15 || width < 360 || d.par || bon ? '33.333%' : '25%';
  const cel = (l: string, v: string, c?: string) => <View key={l} style={{ width: larg, paddingRight: E.s2 }}><T v="mut">{l}</T><T v="b" cor={c}>{v}</T></View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${semana(r.data)}, ${dbr(r.data)}${motorista ? ', ' + motorista : ''}${bloqueado ? ', bloqueado' : ''}${pedido ? ', pedido de liberação enviado' : ''}${conferir ? ', conferir: ' + conferir.join('; ') : ''}, abrir o dia`} onPress={onPress}
      style={({ pressed }) => [{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: E.s4, gap: E.s2, minHeight: 44 }, pressed && { opacity: 0.6 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: E.s2 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{bloqueado ? <Icone n="cadeado" size={14} cor={C.mut} /> : null}<T v="b" style={{ fontSize: 17 }}>{semana(r.data)}, {dbr(r.data)}</T></View>
          {motorista ? <T v="b" cor={C.act} style={{ fontSize: 16 }}>{motorista}</T> : null}
          {empresas ? <T v="mut">{empresas}</T> : null}
          {bloqueado && pedido ? <T v="b" cor={C.warnText} style={{ fontSize: 13 }}>Pedido de liberação enviado</T> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="mut">{liquido ? 'Líquido' : 'Ganho'}</T>
          <T v="h2">{brl(ganho)}</T>
          {liquido && d.dep ? <T v="mut">bruto {brl(d.gan)}</T> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s2 }}>
        {cel('Entregues', num(d.ent))}
        {cel('Insucessos', num(d.fal))}
        {cel('Taxa', t ? pct(d.ent / t) : '—')}
        {cel('Horas', d.hr ? fmtH(d.hr) : '—')}
        {d.par ? cel('Paradas', num(d.par)) : null}
        {bon ? cel('Bônus', brl(bon)) : null}
      </View>
      {conferir ? <SeloConferir motivos={conferir} /> : null}
    </Pressable>
  );
}
export function ComparacaoEquipe({ L, id }: { L: Registro[]; id: string }) {
  const app = useApp();
  const itens = porMotorista(L, app.nome).filter((o) => o.ent + o.fal > 0);
  return <Comparacao titulo="Comparação com a equipe" sub="Média dos motoristas com registro no mês" itens={itens} id={id} media="equipe" />;
}
export const empresasDoDia = (r: Registro, nome: (id: string) => string) => [...new Set(r.dia.rotas.map((x) => x.en || nome(x.emp)))].filter(Boolean).join(', ');

/* ---------- Registros do mês (Motorista e Empresas) ---------- */
// uma linha por dia (e por motorista, quando há mais de um): o mesmo que a lista na tela
export function csvDias(L: Registro[], app: ReturnType<typeof useApp>, liquido: boolean, comMot: boolean) {
  const R = [...L].sort((a, b) => a.data.localeCompare(b.data) || app.nome(a.mot).localeCompare(app.nome(b.mot), 'pt-BR'));
  const cab = ['Data', ...(comMot ? ['Motorista'] : []), 'Empresas', 'Entregues', 'Insucessos', 'Taxa de sucesso', 'Horas (decimal)', 'Paradas', 'Bônus', liquido ? 'Ganho bruto' : 'Ganho', ...(liquido ? ['Despesas', 'Líquido'] : [])];
  const linhas = R.map((r) => {
    const d = r.dia, t = d.ent + d.fal;
    return [dataBR(r.data), ...(comMot ? [app.nome(r.mot)] : []), empresasDoDia(r, (id) => app.empresas.find((e) => e.id === id)?.nome || ''), num(d.ent), num(d.fal), t ? pct(d.ent / t) : '', num(d.hr, 2), num(d.par || 0), num((d.bon || 0) + (d.bex || 0), 2), num(d.gan, 2),
      ...(liquido ? [num(d.dep || 0, 2), num(d.gan - (d.dep || 0), 2)] : [])];
  });
  const x = somar(L);
  return csv([cab, ...linhas, [`Total · ${x.dias} dias`, ...(comMot ? [''] : []), '', num(x.ent), num(x.fal), pct(x.suc), num(x.hr, 2), num(x.par, 0), num(x.bon, 2), num(x.ger, 2), ...(liquido ? [num(x.dep, 2), num(x.liq, 2)] : [])]]);
}
export function RegistrosMes({ L, mostrarMot, onAbrir, arquivo }: { L: Registro[]; mostrarMot?: boolean; onAbrir: (r: Registro) => void; arquivo?: string }) {
  const app = useApp();
  if (!L.length) return null;
  const R = [...L].sort((a, b) => b.data.localeCompare(a.data) || a.mot.localeCompare(b.mot)), s = somar(L);
  return (
    <>
      <View style={{ gap: 2 }}>
        <T v="h2">Registros do mês</T>
        <T v="mut">Toque para abrir ou corrigir o dia</T>
      </View>
      {R.map((r) => <CartaoDia key={r.data + r.mot} r={r} onPress={() => onAbrir(r)} bloqueado={app.travado(r.data, r.mot)} motorista={mostrarMot ? app.nome(r.mot) : undefined} />)}
      <Botao tipo="sec" titulo="Compartilhar CSV" onPress={() => compartilharTexto(`${arquivo || 'registros-do-mes'}.csv`, csvDias(L, app, false, !!mostrarMot), 'text/csv')} />
      <Card style={{ backgroundColor: C.seg }}>
        <T v="b">Total · {plural(s.dias, 'dia', 'dias')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: E.s2 }}>
          {([['Entregues', num(s.ent)], ['Insucessos', num(s.fal)], ['Taxa', pct(s.suc)], ['Horas', fmtH(s.hr)], ['Ganho', brl(s.ger)]] as const).map(([l, v]) => (
            <View key={l} style={{ width: '33.333%', paddingRight: E.s2 }}><T v="mut">{l}</T><T v="b">{v}</T></View>
          ))}
        </View>
      </Card>
    </>
  );
}
