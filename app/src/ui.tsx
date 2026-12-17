import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C, E, F } from './theme';
import { FOGUETE, ICONES } from './icones';
import { nomeMes, somaMes } from './format';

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
export const Card = ({ children, escuro, style }: { children: React.ReactNode; escuro?: boolean; style?: StyleProp<ViewStyle> }) =>
  <View style={[s.card, escuro && { backgroundColor: C.hero, borderColor: C.hero }, style]}>{children}</View>;
export const T = ({ children, v = 't', cor, style }: { children: React.ReactNode; v?: 'h1' | 'h2' | 't' | 'b' | 'm' | 'mut' | 'big'; cor?: string; style?: any }) =>
  <Text style={[s[v], cor ? { color: cor } : null, style]}>{children}</Text>;

export function Botao({ titulo, onPress, tipo = 'primario', off, style }: { titulo: string; onPress: () => void; tipo?: 'primario' | 'acao' | 'sec' | 'perigo'; off?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = { primario: C.btn, acao: C.orange, sec: C.card, perigo: C.card }[tipo];
  const fg = { primario: C.white, acao: C.deep, sec: C.tx, perigo: C.errText }[tipo];
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: tipo === 'sec' || tipo === 'perigo' ? C.ctl : bg, opacity: off ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      <Text style={{ fontFamily: F.tb, fontSize: 15, color: fg }}>{titulo}</Text>
    </Pressable>
  );
}
export function Campo({ rotulo, erro, style, ...p }: TextInputProps & { rotulo: string; erro?: boolean }) {
  return (
    <View style={[{ flex: 1, minWidth: 110 }, style as any]}>
      <Text style={s.rot}>{rotulo}</Text>
      <TextInput placeholderTextColor={C.mut} accessibilityLabel={rotulo} {...p}
        style={[s.input, erro && { borderColor: C.err, borderWidth: 2 }, p.editable === false && { backgroundColor: C.bg, color: C.mut }]} />
    </View>
  );
}
export function Chips<V extends string>({ opcoes, valor, onChange }: { opcoes: [V, string][]; valor: V; onChange: (v: V) => void }) {
  return (
    <View style={s.row}>
      {opcoes.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === valor }} onPress={() => onChange(v)}
          style={[s.chip, v === valor && { backgroundColor: C.btn, borderColor: C.btn }]}>
          <Text style={{ fontFamily: F.tm, fontSize: 14, color: v === valor ? C.white : C.tx }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function SeletorMes({ mes, max, onChange }: { mes: string; max: string; onChange: (m: string) => void }) {
  const seta = (t: string, n: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={n < 0 ? 'Mês anterior' : 'Próximo mês'} disabled={off} onPress={() => onChange(somaMes(mes, n))} style={s.seta}>
      <Text style={{ fontSize: 24, color: off ? C.mut : C.tx, opacity: off ? 0.45 : 1 }}>{t}</Text>
    </Pressable>
  );
  const n = nomeMes(mes);
  return <View style={s.mes}>{seta('‹', -1, false)}<Text style={s.h2}>{n[0].toUpperCase() + n.slice(1)}</Text>{seta('›', 1, mes >= max)}</View>;
}
export const Kpi = ({ l, v, cor }: { l: string; v: string; cor?: string }) => (
  <View style={[s.card, { flexGrow: 1, flexBasis: '46%', padding: E.s4, gap: E.s1 }]}><Text style={s.mut}>{l}</Text><Text style={[s.h2, cor ? { color: cor } : null]}>{v}</Text></View>
);
export const Barra = ({ valor, cor = C.btn, fundo = C.track }: { valor: number; cor?: string; fundo?: string }) => (
  <View style={{ height: 8, borderRadius: 4, backgroundColor: fundo, overflow: 'hidden' }}>
    <View style={{ height: 8, width: `${Math.max(0, Math.min(1, valor || 0)) * 100}%`, backgroundColor: cor }} />
  </View>
);
export const Linha = ({ titulo, sub, direita, subDireita, onPress }: { titulo: string; sub?: string; direita?: string; subDireita?: string; onPress?: () => void }) => (
  <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.linha, pressed && { opacity: 0.6 }]}>
    <View style={{ flex: 1 }}><Text style={s.b}>{titulo}</Text>{sub ? <Text style={s.mut}>{sub}</Text> : null}</View>
    <View style={{ alignItems: 'flex-end' }}>{direita ? <Text style={s.b}>{direita}</Text> : null}{subDireita ? <Text style={s.mut}>{subDireita}</Text> : null}</View>
  </Pressable>
);
export const s = StyleSheet.create({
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
  btn: { minHeight: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: E.s4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 },
  chip: { minHeight: 44, paddingHorizontal: E.s4, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: C.ctl, backgroundColor: C.card },
  mes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 4 },
  seta: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: E.s3, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: E.s3 },
});
