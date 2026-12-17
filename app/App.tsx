import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
import { StoreProvider, useApp } from './src/store';
import { C, E, F } from './src/theme';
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
        <Text style={{ fontFamily: F.t, color: C.onDark }}>Cada entrega, uma missão cumprida.</Text>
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
  // mesmos itens, ícones e ordem do menu da versão web (contorno; preenchido quando ativo)
  type Aba = [Rota['tela'], string, React.ComponentProps<typeof Icone>['n'], React.ComponentProps<typeof Icone>['n']];
  const abas: Aba[] = app.gestor
    ? [['inicio', 'Início', 'casa', 'casa_f'], ['dias', 'Dias', 'dias', 'dias'], ['empresas', 'Empresas', 'empresas', 'empresas_f'], ['mais', 'Mais', 'mais', 'mais']]
    : [['inicio', 'Início', 'casa', 'casa_f'], ['dias', 'Dias', 'dias', 'dias'], ['relatorios', 'Relatórios', 'relatorios', 'relatorios'], ['metas', 'Meta', 'destino', 'destino_f']];
  const aba = ([tela, rotulo, ic, cheio]: Aba) => {
    const on = pilha[0].tela === tela;
    return (
      <Pressable key={tela} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => nav.aba(tela)} style={{ flex: 1, alignItems: 'center', gap: E.s1, paddingVertical: E.s3 }}>
        <Icone n={on ? cheio : ic} cor={on ? C.act : C.mut} />
        <Text style={{ fontFamily: on ? F.tb : F.tm, fontSize: 12, color: on ? C.act : C.mut }}>{rotulo}</Text>
      </Pressable>
    );
  };
  const hora = new Date().getHours();
  const saudacao = app.gestor ? 'Gestor' : hora < 12 ? 'Bom dia,' : hora < 18 ? 'Boa tarde,' : 'Boa noite,';
  const redondo = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#FFFFFF33', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Nav.Provider value={nav}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style="light" />
        <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: C.deep, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: E.s3, paddingHorizontal: E.s4, paddingVertical: E.s3 }}>
            {pilha.length > 1
              ? <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={nav.voltar} style={{ width: 34, height: 44, justifyContent: 'center' }}><Icone n="voltar" cor={C.white} /></Pressable>
              : <Simbolo size={34} neg />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.t, color: C.onDark, fontSize: 13 }}>{saudacao}</Text>
              <Text numberOfLines={1} style={{ fontFamily: F.h, color: C.white, fontSize: 17 }}>{app.eu.nome}</Text>
              {app.offline || app.pend.length ? <Text style={{ fontFamily: F.m, color: C.onDark, fontSize: 12 }}>
                {[app.offline ? 'offline' : '', app.pend.length ? `${app.pend.length} aguardando envio` : ''].filter(Boolean).join(' · ')}
              </Text> : null}
            </View>
            {!app.gestor ? <Pressable accessibilityRole="button" accessibilityLabel="Conta" onPress={() => nav.ir({ tela: 'mais' })} style={redondo}><Icone n="usuario" cor={C.white} /></Pressable> : null}
          </View>
        </SafeAreaView>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView key={pilha.length + r.tela} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: E.s4, gap: E.s4, paddingBottom: 40 }}
            refreshControl={<RefreshControl refreshing={false} onRefresh={app.carregar} colors={[C.btn]} tintColor={C.act} />}>
            <Tela {...(r as any)} />
          </ScrollView>
        </KeyboardAvoidingView>
        <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: C.card }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.line }}>
            {abas.slice(0, 2).map(aba)}
            <Pressable accessibilityRole="button" accessibilityLabel="Registrar dia" onPress={() => nav.ir({ tela: 'registro' })}
              style={{ width: 56, height: 56, marginTop: -22, borderRadius: 16, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: C.orange, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } }}>
              <Icone n="mais_um" size={24} cor={C.deep} />
            </Pressable>
            {abas.slice(2).map(aba)}
          </View>
        </SafeAreaView>
      </View>
    </Nav.Provider>
  );
}
