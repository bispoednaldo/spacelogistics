import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
import { StoreProvider, useApp } from './src/store';
import { C, F } from './src/theme';
import { Botao, Campo, Icone, Simbolo, T, s } from './src/ui';
import { Nav, Rota } from './src/nav';
import Inicio from './src/screens/Inicio';
import Dias from './src/screens/Dias';
import Registro from './src/screens/Registro';
import Metas from './src/screens/Metas';
import Relatorios from './src/screens/Relatorios';
import { Empresas, EditarEmpresa, Usuarios, EditarUsuario } from './src/screens/Cadastros';
import { Mais, Fechamento, Historico } from './src/screens/Mais';

export default function App() {
  const [ok] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold, IBMPlexMono_500Medium });
  if (!ok) return <View style={{ flex: 1, backgroundColor: C.deep }} />;
  return <SafeAreaProvider><StoreProvider><Raiz /></StoreProvider></SafeAreaProvider>;
}

function Entrada() {
  const { fase, erro, base, login, sair, carregar } = useApp();
  const [url, setUrl] = useState(base || 'https://');
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  useEffect(() => { if (base) setUrl(base); }, [base]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.deep, justifyContent: 'center', padding: 24, gap: 16 }}>
      <StatusBar style="light" />
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Simbolo size={96} neg />
        <Text style={{ fontFamily: F.h, fontSize: 28, letterSpacing: 4, color: C.white }}>SPACE</Text>
        <Text style={{ fontFamily: F.h, fontSize: 14, letterSpacing: 7, color: C.white, marginTop: -12 }}>LOGISTICS</Text>
        <Text style={{ fontFamily: F.t, color: C.onDark }}>Gestão de Entregas</Text>
      </View>
      {fase === 'abrindo' ? <ActivityIndicator color={C.cyan} size="large" /> : (
        <View style={[s.card, { gap: 12 }]}>
          {fase === 'erro' ? <>
            <T>{erro}</T>
            <Botao titulo="Tentar de novo" onPress={carregar} />
            <Botao titulo="Sair" tipo="sec" onPress={sair} />
          </> : <>
            <Campo rotulo="Endereço do app" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            {msg ? <T cor={C.errText}>{msg}</T> : null}
            <Botao titulo={indo ? 'Abrindo…' : 'Entrar com e-mail'} off={indo} onPress={async () => {
              setMsg(''); setIndo(true);
              try { await login(url); } catch (e: any) { setMsg(e.message || 'Não foi possível entrar.'); }
              setIndo(false);
            }} />
            <T v="mut">Você receberá um código no e-mail cadastrado pelo gestor.</T>
          </>}
        </View>
      )}
    </SafeAreaView>
  );
}

function Raiz() {
  const app = useApp();
  const [pilha, setPilha] = useState<Rota[]>([{ tela: 'inicio' }]);
  const nav = {
    ir: (r: Rota) => setPilha((p) => [...p, r]),
    aba: (tela: Rota['tela']) => setPilha([{ tela }]),
    voltar: () => setPilha((p) => (p.length > 1 ? p.slice(0, -1) : p)),
  };
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { if (pilha.length > 1) { nav.voltar(); return true; } return false; });
    return () => h.remove();
  }, [pilha.length]);
  useEffect(() => { setPilha([{ tela: 'inicio' }]); }, [app.gestor, app.fase]);

  if (app.fase !== 'pronto') return <Entrada />;
  const r = pilha[pilha.length - 1];
  const telas = { inicio: Inicio, dias: Dias, registro: Registro, metas: Metas, relatorios: Relatorios, empresas: Empresas, empresa: EditarEmpresa,
    usuarios: Usuarios, usuario: EditarUsuario, mais: Mais, fechamento: Fechamento, historico: Historico };
  const Tela = telas[r.tela];
  const abas: [Rota['tela'], string, React.ComponentProps<typeof Icone>['n']][] = app.gestor
    ? [['inicio', 'Início', 'casa'], ['dias', 'Dias', 'coleta'], ['empresas', 'Empresas', 'empresas'], ['mais', 'Mais', 'relatorios']]
    : [['inicio', 'Início', 'casa'], ['dias', 'Dias', 'coleta'], ['metas', 'Meta', 'destino'], ['mais', 'Mais', 'relatorios']];
  const aba = ([tela, rotulo, ic]: (typeof abas)[number]) => {
    const on = pilha[0].tela === tela;
    return (
      <Pressable key={tela} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => nav.aba(tela)} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8 }}>
        <Icone n={ic} cor={on ? C.blue : C.mut} />
        <Text style={{ fontFamily: on ? F.tb : F.tm, fontSize: 12, color: on ? C.blue : C.mut }}>{rotulo}</Text>
      </Pressable>
    );
  };
  return (
    <Nav.Provider value={nav}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.deep }} edges={['top', 'left', 'right']}>
        <StatusBar style="light" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 }}>
          {pilha.length > 1
            ? <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={nav.voltar} style={{ width: 34 }}><Text style={{ color: C.white, fontSize: 28 }}>‹</Text></Pressable>
            : <Simbolo size={34} neg />}
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.tb, color: C.white, fontSize: 15 }}>{app.eu.nome}</Text>
            <Text style={{ fontFamily: F.m, color: C.onDark, fontSize: 12 }}>
              {app.gestor ? 'gestor' : 'motorista'}{app.offline ? ' · offline' : ''}{app.pend.length ? ` · ${app.pend.length} aguardando envio` : ''}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={app.carregar} style={{ padding: 8 }}><Text style={{ fontFamily: F.tm, color: C.cyan }}>Atualizar</Text></Pressable>
        </View>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.mist }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView key={pilha.length + r.tela} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
            <Tela {...(r as any)} />
          </ScrollView>
        </KeyboardAvoidingView>
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: C.white }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.line }}>
            {abas.slice(0, 2).map(aba)}
            <Pressable accessibilityRole="button" accessibilityLabel="Registrar dia" onPress={() => nav.ir({ tela: 'registro' })}
              style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 30, color: C.deep, fontFamily: F.hm }}>+</Text>
            </Pressable>
            {abas.slice(2).map(aba)}
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </Nav.Provider>
  );
}
