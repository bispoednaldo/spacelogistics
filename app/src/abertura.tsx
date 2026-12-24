// Tela de abertura: o logo animado enquanto o app carrega. A regra do movimento está em aberturaLogica.ts
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { C, F } from './theme';
import { FOGUETE, ICONES } from './icones';
import { Botao, T as Txt, s } from './ui';
import { CICLO, MINIMO, PINO, chama, cheio, foguete, luz, onda, pino, verde, type Curva } from './aberturaLogica';

// mesmo tamanho do logo na tela de abertura do Android (imagem de 1024 px em 280 dp, logo com 635 px): a troca não pisca
const nativo = Platform.OS !== 'web'; // no navegador (prévia) a repetição não funciona com o motor nativo
const LADO = 173.6, k = LADO / 100;
const cheia = { position: 'absolute', left: 0, top: 0, width: LADO, height: LADO } as const;

const Rota = ({ cor }: { cor: string }) => (
  <Svg width={LADO} height={LADO} viewBox="0 0 100 100">
    <G transform="translate(7 0) skewX(-8)">
      <Path d="M71 29H41A10.5 10.5 0 0 0 41 50H59A10.5 10.5 0 0 1 59 71H34" fill="none" stroke={cor} strokeWidth="11" />
      <Path d="M50 42V58" stroke={C.deep} strokeWidth="3.6" />
    </G>
  </Svg>
);
const CHAMA = { l: 8, h: 13 };
const FAIXAS = [{ y: 60.5, h: 21 }, { y: 39.5, h: 21.4 }, { y: 18.5, h: 21.4 }]; // sobra de 0,4 para não aparecer emenda

function LogoAnimado({ t }: { t: Animated.Value }) {
  const m = useMemo(() => {
    const em = (c: Curva, f = 1, soma = 0) => t.interpolate({ inputRange: c.inputRange, outputRange: c.outputRange.map((v) => v * f + soma) });
    return {
      x: em(foguete.x, k, -14 * k), y: em(foguete.y, k, -14 * k), esc: em(foguete.escala),
      giro: t.interpolate({ inputRange: foguete.giro.inputRange, outputRange: foguete.giro.outputRange.map((v) => `${v}deg`) }),
      cheio: em(cheio), verde: em(verde),
      // a escala parte do meio da chama: a subida compensa, para ela ficar presa à saída do foguete
      fogo: em(chama, 0.8), fogoY: em(chama, (0.8 * CHAMA.h * k) / 2, (-CHAMA.h * k) / 2), pino: em(pino), ondaE: em(onda.escala), ondaO: em(onda.opaca),
      // a janela anda e o desenho dentro dela anda ao contrário: o S fica parado e só a luz avança
      luz: luz.map((c, i) => (i === 1 ? { fora: em(c, k), dentro: em(c, -k) } : { fora: em(c, k, -LADO), dentro: em(c, -k, LADO) })),
    };
  }, [t]);
  const disco = (raio: number) => ({ position: 'absolute', left: (PINO.x - raio) * k, top: (PINO.y - raio) * k, width: 2 * raio * k, height: 2 * raio * k, borderRadius: raio * k } as const);
  return (
    <View style={{ width: LADO, height: LADO }}>
      <View style={[cheia, { opacity: 0.2 }]}><Rota cor={C.white} /></View>
      {FAIXAS.map((f, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: 0, top: f.y * k, width: LADO, height: f.h * k, overflow: 'hidden', transform: [{ translateX: m.luz[i].fora }] }}>
          <Animated.View style={{ position: 'absolute', left: 0, top: -f.y * k, transform: [{ translateX: m.luz[i].dentro }] }}><Rota cor={C.white} /></Animated.View>
        </Animated.View>
      ))}
      <Animated.View style={[cheia, { opacity: m.cheio }]}><Rota cor={C.white} /></Animated.View>
      <Animated.View style={[disco(11.5), { borderWidth: 2, borderColor: C.metaH4, opacity: m.ondaO, transform: [{ scale: m.ondaE }] }]} />
      <Animated.View style={[disco(12.5), { transform: [{ scale: m.pino }] }]}>
        <Svg width="100%" height="100%" viewBox="-1 -1 25 25"><Circle cx="11.5" cy="11.5" r="11.5" fill={C.orange} /><Circle cx="11.5" cy="11.5" r="5" fill={C.deep} /></Svg>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: m.verde }]}>
          <Svg width="100%" height="100%" viewBox="-1 -1 25 25"><Circle cx="11.5" cy="11.5" r="11.6" fill={C.metaH4} /><G transform="translate(4.3 4.3) scale(0.9)">{ICONES.check.map((d, i) => <Path key={i} d={d} fill={C.deep} stroke={C.deep} strokeWidth="0.7" />)}</G></Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: 28 * k, height: 28 * k, transform: [{ translateX: m.x }, { translateY: m.y }, { rotate: m.giro }, { scale: m.esc }] }}>
        <Animated.View style={{ position: 'absolute', left: (14 - CHAMA.l / 2) * k, top: 24.6 * k, width: CHAMA.l * k, height: CHAMA.h * k, transform: [{ translateY: m.fogoY }, { scaleY: m.fogo }] }}>
          <Svg width="100%" height="100%" viewBox="0 0 8 13">
            <Path d="M0.9 0H7.1C8.2 4 6 8.2 4 13C2 8.2 -0.2 4 0.9 0Z" fill={C.orange} />
            <Path d="M2.3 0H5.7C6.3 2.6 5.2 5 4 8C2.8 5 1.7 2.6 2.3 0Z" fill={C.metaH2} />
          </Svg>
        </Animated.View>
        <Svg width="100%" height="100%" viewBox="-14 -14 28 28">
          <G transform="translate(-12.4 -12.4) scale(1.55)">{FOGUETE.map((d, i) => <Path key={i} d={d} fill={C.cyan} stroke={C.deep} strokeWidth="0.6" />)}</G>
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Cobre o app enquanto `abrindo`. Aparece antes das fontes; `letras` diz quando já dá para escrever o nome. */
export default function Abertura({ abrindo, letras, cancelar }: { abrindo: boolean; letras: boolean; cancelar?: () => void }) {
  const t = useRef(new Animated.Value(0)).current, some = useRef(new Animated.Value(1)).current, nome = useRef(new Animated.Value(0)).current;
  const [visivel, setVisivel] = useState(true), [demora, setDemora] = useState(false);
  const inicio = useRef(0), parado = useRef(false);
  // voltou a carregar (acessar novamente): começa outra vez
  useEffect(() => { if (abrindo) { some.stopAnimation(); some.setValue(1); if (!visivel) t.setValue(0); setVisivel(true); } }, [abrindo]);
  useEffect(() => {
    if (!visivel) return;
    let vivo = true, volta: Animated.CompositeAnimation | undefined;
    inicio.current = Date.now(); t.setValue(0);
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((menos) => {
      if (!vivo) return;
      parado.current = menos; // "remover animações" ligado no aparelho: logo parado
      if (menos) return;
      volta = Animated.loop(Animated.timing(t, { toValue: 1, duration: CICLO, easing: Easing.linear, useNativeDriver: nativo }));
      inicio.current = Date.now(); // conta de quando o foguete sai de fato, não de quando a tela montou
      volta.start();
    });
    return () => { vivo = false; volta?.stop(); };
  }, [visivel]);
  useEffect(() => { if (letras) Animated.timing(nome, { toValue: 1, duration: 300, useNativeDriver: nativo }).start(); }, [letras]);
  useEffect(() => {
    if (abrindo) { const d = setTimeout(() => setDemora(true), 20000); return () => { clearTimeout(d); setDemora(false); }; }
    if (!visivel) return;
    const falta = parado.current ? 0 : Math.max(0, MINIMO - (Date.now() - inicio.current));
    const d = setTimeout(() => Animated.timing(some, { toValue: 0, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: nativo }).start(({ finished }) => { if (finished) setVisivel(false); }), falta);
    return () => clearTimeout(d);
  }, [abrindo]);
  if (!visivel) return null;
  return (
    <Animated.View pointerEvents="auto" style={[StyleSheet.absoluteFill, { backgroundColor: C.deep, alignItems: 'center', justifyContent: 'center', opacity: some }]}>
      <StatusBar style="light" />
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Abrindo o Space Logistics"><LogoAnimado t={t} /></View>
      {letras ? (
        <Animated.View style={{ position: 'absolute', top: '50%', left: 24, right: 24, marginTop: LADO / 2 + 4, alignItems: 'center', gap: 16, opacity: nome }}>
          <View importantForAccessibility="no-hide-descendants" style={{ alignItems: 'center' }}>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.h, fontSize: 28, letterSpacing: 4, marginRight: -4, color: C.white }}>SPACE</Text>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.h, fontSize: 14, letterSpacing: 7, marginRight: -7, color: C.white }}>LOGISTICS</Text>
          </View>
          {abrindo && demora && cancelar ? (
            <View accessibilityLiveRegion="polite" style={[s.card, { alignSelf: 'stretch', gap: 12 }]}><Txt>Está demorando mais que o normal.</Txt><Botao titulo="Cancelar e tentar de novo" tipo="sec" onPress={cancelar} /></View>
          ) : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
