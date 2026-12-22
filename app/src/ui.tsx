import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C, E, F } from './theme';
import { FOGUETE, ICONES } from './icones';
import { nomeMes, somaMes } from './format';
import { useApp } from './store';

export function Simbolo({ size = 48, neg = false }: { size?: number; neg?: boolean }) {
  const sq = neg ? C.white : C.deep, sk = neg ? C.deep : C.white;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Space Logistics">
      <Rect x="3" y="3" width="94" height="94" rx="24" fill={sq} />
      <G transform="translate(7 0) skewX(-8)">
        <Path d="M71 29H41A10.5 10.5 0 0 0 41 50H59A10.5 10.5 0 0 1 59 71H34" fill="none" stroke={sk} strokeWidth="11" />
        <Path d="M50 42V58" stroke={sq} strokeWidth="3.6" />
      </G>
      <Circle cx="76.2" cy="27" r="11.5" fill={C.orange} />
      <Circle cx="76.2" cy="27" r="5" fill={sq} />
      <G transform="translate(32 68) rotate(45) translate(-8 -8) scale(1.55)">
        {FOGUETE.map((d, i) => <Path key={i} d={d} fill={C.cyan} stroke={sq} strokeWidth="0.6" />)}
      </G>
    </Svg>
  );
}
export const Icone = ({ n, size = 22, cor = C.tx }: { n: keyof typeof ICONES; size?: number; cor?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">{ICONES[n].map((d, i) => <Path key={i} d={d} fill={cor} />)}</Svg>
);
export const Card = ({ children, escuro, style, accessibilityRole }: { children: React.ReactNode; escuro?: boolean; style?: StyleProp<ViewStyle>; accessibilityRole?: 'alert' }) =>
  <View accessibilityRole={accessibilityRole} style={[s.card, escuro && { backgroundColor: C.hero, borderColor: C.hero }, style]}>{children}</View>;
export const T = ({ children, v = 't', cor, style }: { children: React.ReactNode; v?: 'h1' | 'h2' | 't' | 'b' | 'm' | 'mut' | 'big'; cor?: string; style?: any }) =>
  <Text maxFontSizeMultiplier={1.5} accessibilityRole={v === 'h1' || v === 'h2' ? 'header' : undefined} style={[s[v], cor ? { color: cor } : null, style]}>{children}</Text>;

// texto com ícone Bootstrap na frente (no lugar de setas e sinais digitados)
export const TI = ({ n, children, v = 'b', cor, size = 13, style }: { n?: keyof typeof ICONES | null; children: React.ReactNode; v?: 't' | 'b' | 'mut'; cor?: string; size?: number; style?: any }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
    {n ? <View style={{ width: size, flexShrink: 0 }}><Icone n={n} size={size} cor={cor || C.tx} /></View> : null}
    <T v={v} cor={cor} style={[{ flexShrink: 1 }, style]}>{children}</T>
  </View>
);
export function Botao({ titulo, onPress, tipo = 'primario', off, style, rotulo, icone }: { titulo: string; rotulo?: string; icone?: keyof typeof ICONES; onPress: () => unknown; tipo?: 'primario' | 'acao' | 'sec' | 'perigo'; off?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = { primario: C.btn, acao: C.acao, sec: C.card, perigo: C.card }[tipo];
  const fg = { primario: C.white, acao: C.white, sec: C.tx, perigo: C.errText }[tipo];
  const ocupado = useRef(false);
  const tocar = () => {
    if (ocupado.current) return;
    const r = onPress() as any;
    if (r && typeof r.then === 'function') { ocupado.current = true; r.finally(() => { ocupado.current = false; }); }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ disabled: !!off }} disabled={off} onPress={tocar}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: tipo === 'sec' || tipo === 'perigo' ? C.ctl : bg, opacity: off ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        {icone ? <Icone n={icone} size={18} cor={fg} /> : null}
        <Text maxFontSizeMultiplier={1.4} style={{ flexShrink: 1, fontFamily: tipo === 'acao' ? F.h : F.tb, fontSize: 15, color: fg, textAlign: 'center' }}>{titulo}</Text>
      </View>
    </Pressable>
  );
}
// ação discreta: só texto, com área de toque de 44
export const Discreto = ({ titulo, rotulo, cor, onPress }: { titulo: string; rotulo?: string; cor?: string; onPress: () => unknown }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={() => { onPress(); }} style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: E.s2, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
    <T v="b" cor={cor || C.act} style={{ fontSize: 14 }}>{titulo}</T>
  </Pressable>
);
// caixa de seleção com texto: a linha inteira é a área de toque
export const Marca = ({ on, onPress, rotulo, children }: { on: boolean; onPress: () => void; rotulo: string; children: React.ReactNode }) => (
  <Pressable accessibilityRole="checkbox" accessibilityLabel={rotulo} accessibilityState={{ checked: on }} onPress={onPress} style={({ pressed }) => [{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: E.s3 }, pressed && { opacity: 0.6 }]}>
    <Icone n={on ? 'marcado' : 'desmarcado'} size={20} cor={on ? C.act : C.mut} />
    <View style={{ flex: 1 }}>{children}</View>
  </Pressable>
);
export const Selo = ({ n, children, ok }: { n?: keyof typeof ICONES | null; children: React.ReactNode; ok?: boolean }) => (
  <View style={{ alignSelf: 'flex-start', flexShrink: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: ok ? C.okBg : C.warnBg }}>
    <TI n={n} size={12} cor={ok ? C.okText : C.warnText} style={{ fontSize: 12 }}>{children}</TI>
  </View>
);
// erro: true mostra "Obrigatório"; um texto mostra a mensagem. A cor sozinha não basta: o texto e o estado vão para o leitor de tela
export function Campo({ rotulo, erro, style, ...p }: TextInputProps & { rotulo: string; erro?: boolean | string }) {
  const msg = erro ? (typeof erro === 'string' ? erro : 'Obrigatório') : '';
  return (
    <View style={[{ flexShrink: 0 }, style as any]}>
      <Text maxFontSizeMultiplier={1.5} style={s.rot}>{rotulo}</Text>
      <TextInput maxFontSizeMultiplier={1.5} placeholderTextColor={C.mut} accessibilityLabel={msg ? `${rotulo}, ${msg}` : rotulo} accessibilityState={{ disabled: p.editable === false }} {...p}
        style={[s.input, p.multiline && { minHeight: 96, paddingVertical: 10, lineHeight: 22 }, !!msg && { borderColor: C.err, borderWidth: 2 }, p.editable === false && { backgroundColor: C.bg, color: C.mut }]} />
      {msg ? <Text maxFontSizeMultiplier={1.5} accessibilityLiveRegion="polite" style={{ fontFamily: F.tm, fontSize: 13, color: C.errText, marginTop: E.s1 }}>{msg}</Text> : null}
    </View>
  );
}
export function Chips<V extends string>({ opcoes, valor, onChange }: { opcoes: [V, string][]; valor: V; onChange: (v: V) => void }) {
  return (
    <View style={s.row}>
      {opcoes.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === valor }} onPress={() => onChange(v)}
          style={[s.chip, { maxWidth: '100%', paddingVertical: 8 }, v === valor && { backgroundColor: C.btn, borderColor: C.btn }]}>
          <Text style={{ flexShrink: 1, fontFamily: F.tm, fontSize: 14, color: v === valor ? C.white : C.tx }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function SeletorMes({ mes, max, onChange }: { mes: string; max: string; onChange: (m: string) => void }) {
  const seta = (n: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={n < 0 ? 'Mês anterior' : 'Próximo mês'} disabled={off} onPress={() => onChange(somaMes(mes, n))} style={s.seta}>
      <View style={{ opacity: off ? 0.45 : 1 }}><Icone n={n < 0 ? 'esq' : 'dir'} size={20} cor={off ? C.mut : C.tx} /></View>
    </Pressable>
  );
  const n = nomeMes(mes);
  return <View style={s.mes}>{seta(-1, false)}<Text style={s.h2}>{n[0].toUpperCase() + n.slice(1)}</Text>{seta(1, mes >= max)}</View>;
}
export const Kpi = ({ l, v, cor }: { l: string; v: string; cor?: string }) => (
  <View style={[s.card, { flexGrow: 1, flexBasis: '46%', padding: E.s4, gap: E.s1 }]}><Text style={s.mut}>{l}</Text><Text style={[s.h2, cor ? { color: cor } : null]}>{v}</Text></View>
);
// `concluida`: meta batida (100% ou mais) deixa a barra verde; as demais barras não mudam
export const Barra = ({ valor, cor = C.btn, fundo = C.track, concluida }: { valor: number; cor?: string; fundo?: string; concluida?: boolean }) => (
  <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.max(0, Math.min(1, valor || 0)) * 100) }} style={{ height: 8, borderRadius: 4, backgroundColor: fundo, overflow: 'hidden' }}>
    <View style={{ height: 8, width: `${Math.max(0, Math.min(1, valor || 0)) * 100}%`, backgroundColor: concluida ? C.ok : cor }} />
  </View>
);
// duas ou três colunas iguais (campos lado a lado)
export const Par = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.row, style]}>{React.Children.toArray(children).map((c, i) => <View key={i} style={{ flex: 1, minWidth: 80 }}>{c}</View>)}</View>
);
// lista sem divisória depois do último item
export const Lista = ({ children }: { children: React.ReactNode }) => {
  const l = React.Children.toArray(children).filter(React.isValidElement) as React.ReactElement<any>[];
  return <View>{l.map((c, i) => (i === l.length - 1 ? React.cloneElement(c, { ultima: true }) : c))}</View>;
};
export function Abas<V extends string>({ opcoes, valor, onChange }: { opcoes: [V, string][]; valor: V; onChange: (v: V) => void }) {
  return (
    <View accessibilityRole="tablist" style={s.abas}>
      {opcoes.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === valor }} onPress={() => onChange(v)} style={[s.aba, v === valor && s.abaOn]}>
          <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: F.tb, fontSize: 13, color: v === valor ? C.tx : C.mut, textAlign: 'center' }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}
// lista suspensa (como o <select> da web)
export function Seletor<V extends string>({ rotulo, opcoes, valor, onChange }: { rotulo: string; opcoes: [V, string][]; valor: V; onChange: (v: V) => void }) {
  const [aberto, setAberto] = React.useState(false);
  return (
    <View>
      <Text style={s.rot}>{rotulo}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityValue={{ text: opcoes.find(([v]) => v === valor)?.[1] || 'nenhum' }} accessibilityHint="Abre a lista de opções" onPress={() => setAberto(true)} style={[s.input, s.sel]}>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.t, fontSize: 16, color: C.tx }}>{opcoes.find(([v]) => v === valor)?.[1] || '—'}</Text>
        <Icone n="chevron_b" size={16} cor={C.mut} />
      </Pressable>
      <Folha aberta={aberto} fechar={() => setAberto(false)} titulo={rotulo}>
        {opcoes.map(([v, l]) => (
          <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === valor }} onPress={() => { onChange(v); setAberto(false); }} style={s.linha}>
            <Text style={{ fontFamily: v === valor ? F.tb : F.t, fontSize: 16, color: v === valor ? C.act : C.tx }}>{l}</Text>
          </Pressable>
        ))}
      </Folha>
    </View>
  );
}
export const Folha = ({ aberta, fechar, titulo, children }: { aberta: boolean; fechar: () => void; titulo: string; children: React.ReactNode }) => {
  const margem = useSafeAreaInsets().bottom; // o modal vai até atrás da barra de navegação
  return (
  <Modal visible={aberta} transparent animationType="slide" onRequestClose={fechar}>
    <Pressable accessibilityLabel="Fechar" style={{ flex: 1, backgroundColor: '#0008' }} onPress={fechar} />
    <View style={[s.folha, { paddingBottom: E.s5 + margem }]}>
      <T v="h2">{titulo}</T>
      <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </View>
  </Modal>
  );
};
export const Linha = ({ titulo, sub, direita, subDireita, onPress, ultima, corDireita }: { titulo: string; sub?: string; direita?: string; subDireita?: string; onPress?: () => void; ultima?: boolean; corDireita?: string }) => (
  <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.linha, ultima && { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
    <View style={{ flex: 1 }}><Text style={s.b}>{titulo}</Text>{sub ? <Text style={s.mut}>{sub}</Text> : null}</View>
    <View style={{ alignItems: 'flex-end' }}>{direita === '›' ? <Icone n="avancar" size={14} cor={C.mut} /> : direita ? <Text style={[s.b, corDireita ? { color: corDireita } : null]}>{direita}</Text> : null}{subDireita ? <Text style={s.mut}>{subDireita}</Text> : null}</View>
  </Pressable>
);
const estilos = () => StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: E.s4, gap: E.s3 },
  h1: { fontFamily: F.h, fontSize: 24, color: C.tx },
  h2: { fontFamily: F.h, fontSize: 18, color: C.tx },
  big: { fontFamily: F.h, fontSize: 36, color: C.tx },
  t: { fontFamily: F.t, fontSize: 15, color: C.graphite, lineHeight: 22 },
  b: { fontFamily: F.tb, fontSize: 15, color: C.tx },
  m: { fontFamily: F.m, fontSize: 13, color: C.mut },
  mut: { fontFamily: F.t, fontSize: 13, color: C.mut },
  rot: { fontFamily: F.tm, fontSize: 13, color: C.mut, marginBottom: E.s1 },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.ctl, borderRadius: 10, paddingHorizontal: 12, fontFamily: F.t, fontSize: 16, color: C.tx, backgroundColor: C.card },
  btn: { minHeight: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: E.s4, paddingVertical: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 },
  chip: { minHeight: 44, paddingHorizontal: E.s4, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: C.ctl, backgroundColor: C.card },
  mes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 4 },
  abas: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: C.seg, borderRadius: 12, padding: 3 },
  aba: { flexGrow: 1, flexBasis: '28%', minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingHorizontal: 4 },
  abaOn: { backgroundColor: C.card },
  sel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  folha: { backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: E.s5, gap: E.s3, maxHeight: '70%' },
  seta: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: E.s3, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: E.s3 },
});
export const s = estilos();
export const recriarEstilos = () => { Object.assign(s, estilos()); };

/* mês fora dos 90 dias do boot: esqueleto enquanto lê, cartão de erro com "Tentar de novo" se falhar.
   Devolve true quando o mês já pode ser mostrado; as telas só desenham o conteúdo nesse caso (nunca um "Sem registros" falso). */
export function MesEstado({ mes }: { mes: string }) {
  const app = useApp(), e = app.mesEstado(mes);
  if (e.estado === 'ok') return null;
  if (e.estado === 'erro') return (
    <Card accessibilityRole="alert" style={{ borderColor: C.err }}>
      <T v="b">Não foi possível carregar {nomeMes(mes)}</T>
      <T v="mut">{e.erro}</T>
      <Botao titulo="Tentar de novo" onPress={() => app.garantirMes(mes, true)} />
    </Card>
  );
  return (
    <View accessibilityLabel={`Carregando ${nomeMes(mes)}`} accessibilityLiveRegion="polite" style={{ gap: E.s3 }}>
      {[96, 72, 140].map((h, i) => <View key={i} style={{ height: h, borderRadius: 14, backgroundColor: C.track, opacity: 0.7 }} />)}
    </View>
  );
}
export const mesPronto = (app: { mesEstado: (m: string) => { estado: string } }, mes: string) => app.mesEstado(mes).estado === 'ok';
