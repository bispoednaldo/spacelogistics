import React, { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Text, View, Appearance, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
import { StoreProvider, useApp, confirmar } from './src/store';
import Atualizacao from './src/atualizacao';
import Abertura from './src/abertura';
import { C, E, F, aplicarTema, escuro, type Tema } from './src/theme';
import { TemaCtx, useTema } from './src/tema';
import { definirTela, sujo } from './src/lembrar';
import { API_PADRAO } from './src/config';
import { assinarLogin, diarioLogin, estadoLogin, jaAutorizei, reiniciarLogin, cancelarLogin } from './src/auth';
import { MSG as MSG_LOGIN } from './src/loginLogica';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Botao, Campo, Folha, Icone, Simbolo, T, recriarEstilos, s } from './src/ui';
import { nomeMes, somaMes } from './src/format';
import { Nav, Rota } from './src/nav';
import Inicio from './src/screens/Inicio';
import Dias from './src/screens/Dias';
import Registro from './src/screens/Registro';
import Metas from './src/screens/Metas';
import Relatorios from './src/screens/Relatorios';
import Config from './src/screens/Config';
import { EditarEmpresa, EditarUsuario } from './src/screens/Cadastros';
import { Empresas, Motorista } from './src/screens/Desempenho';
import { Conta, Mais } from './src/screens/Mais';
import Quinzena from './src/screens/Quinzena';
import MeuDesempenho from './src/screens/MeuDesempenho';
import Pendencias from './src/screens/Pendencias';
import Pagamentos from './src/screens/Pagamentos';
import Alertas from './src/screens/Alertas';
import { useAvisos } from './src/avisosApp';

export default function App() {
  const [carregou, erroFonte] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold, IBMPlexMono_500Medium });
  const ok = carregou || !!erroFonte; // sem a fonte da marca o app abre com a do aparelho, em vez de não abrir
  const [tema, setTema] = useState<Tema | null>(null);
  const usar = (v: Tema) => { Appearance.setColorScheme?.(v === 'auto' ? 'unspecified' : v === 'escuro' ? 'dark' : 'light'); aplicarTema(v); recriarEstilos(); setTema(v); };
  useEffect(() => { AsyncStorage.getItem('tema').then((v) => usar((v as Tema) || 'auto')); }, []);
  // "Automático" acompanha a troca de tema do aparelho com o app aberto
  useEffect(() => {
    if (tema !== 'auto') return;
    const s = Appearance.addChangeListener(() => usar('auto'));
    return () => s.remove();
  }, [tema]);
  const mudar = (v: Tema) => { AsyncStorage.setItem('tema', v); usar(v); };
  // a abertura fica por cima e é uma só do primeiro quadro até o app estar pronto: o app carrega por trás, sem recomeçar a animação
  const [abre, setAbre] = useState<{ abrindo: boolean; cancelar?: () => void }>({ abrindo: true });
  return (
    <View style={{ flex: 1, backgroundColor: C.deep }}>
      <View style={{ flex: 1 }} importantForAccessibility={abre.abrindo ? 'no-hide-descendants' : 'auto'}>
      {ok && tema ? (
        <TemaCtx.Provider value={{ tema, mudar }}>
          <SafeAreaProvider><StoreProvider><AvisaFase f={setAbre} /><Raiz /><Atualizacao /></StoreProvider></SafeAreaProvider>
        </TemaCtx.Provider>
      ) : null}
      </View>
      <Abertura abrindo={abre.abrindo} letras={ok} cancelar={abre.cancelar} />
    </View>
  );
}

function AvisaFase({ f }: { f: (x: { abrindo: boolean; cancelar?: () => void }) => void }) {
  const { fase, cancelarEntrada } = useApp();
  useEffect(() => f({ abrindo: fase === 'abrindo', cancelar: cancelarEntrada }), [fase]);
  return null;
}

function Entrada() {
  const { fase, erro, base, ultimo, login, acessarDeNovo, trocarConta, carregar } = useApp();
  // o endereço é informação interna: só é pedido se o app foi compilado sem um (desenvolvimento)
  const [url, setUrl] = useState(API_PADRAO || base || 'https://');
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  useEffect(() => { if (fase === 'login' || fase === 'erro') setIndo(false); }, [fase]); // cancelou a abertura: os botões voltam na hora
  const [lg, setLg] = useState(estadoLogin());
  const [aindaSem, setAindaSem] = useState(false);
  const [detalhes, setDetalhes] = useState(false);
  useEffect(() => assinarLogin(() => { setLg({ ...estadoLogin() }); }), []);
  // o navegador não devolveu ao app: instruções e saídas, em vez de ficar preso em "Redirecting…"
  const ajuda = lg.aguardando && lg.semRetorno ? (
    <View style={{ gap: 10 }}>
      <T>{MSG_LOGIN.semRetorno}</T>
      {aindaSem ? <T cor={C.errText}>{MSG_LOGIN.aindaSem}</T> : null}
      <Botao titulo="Já autorizei, continuar" onPress={async () => { if (!(await jaAutorizei())) setAindaSem(true); }} />
      <Botao titulo="Entrar de novo" tipo="sec" onPress={() => reiniciarLogin()} />
      <Botao titulo="Cancelar" tipo="sec" onPress={() => cancelarLogin()} />
    </View>
  ) : null;
  useEffect(() => { if (base && !API_PADRAO) setUrl(base); }, [base]);
  const tentar = async (f: (u: string) => Promise<unknown>) => {
    setMsg(''); setIndo(true);
    try { await f(url); } catch (e: any) { setMsg(e.message || 'Não foi possível entrar.'); }
    setIndo(false);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.deep, justifyContent: 'center', padding: 24, gap: 16 }}>
      <StatusBar style="light" />
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Simbolo size={96} neg />
        <Text style={{ fontFamily: F.h, fontSize: 28, letterSpacing: 4, color: C.white }}>SPACE</Text>
        <Text style={{ fontFamily: F.h, fontSize: 14, letterSpacing: 7, color: C.white, marginTop: -12 }}>LOGISTICS</Text>
        <Text style={{ fontFamily: F.t, color: C.onDark }}>Cada entrega, uma missão cumprida.</Text>
      </View>
      {fase === 'abrindo' ? null : (
        <View style={[s.card, { gap: 12 }]}>
          {ajuda}
          {fase === 'erro' ? <>
            <T>{erro}</T>
            {msg ? <T cor={C.errText}>{msg}</T> : null}
            <Botao titulo="Tentar de novo" onPress={carregar} />
            <Botao titulo="Entrar com outro e-mail" tipo="sec" off={indo} onPress={() => tentar(trocarConta)} />
          </> : <>
            {API_PADRAO ? null : <Campo rotulo="Endereço do servidor" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />}
            {msg ? <T cor={C.errText}>{msg}</T> : null}
            {ultimo ? <>
              <Botao titulo={indo ? 'Abrindo…' : 'Acessar novamente'} off={indo} onPress={() => tentar(acessarDeNovo)} />
              <T v="mut" style={{ textAlign: 'center' }}>{ultimo}</T>
              <Botao titulo="Entrar com outro e-mail" tipo="sec" off={indo} onPress={() => tentar(trocarConta)} />
            </> : <>
              <Botao titulo={indo ? 'Abrindo…' : 'Entrar com e-mail'} off={indo} onPress={() => tentar(login)} />
              <T v="mut">Você receberá um código no e-mail cadastrado pelo gestor.</T>
              <Botao titulo="Entrar com outro e-mail" tipo="sec" off={indo} onPress={() => tentar(trocarConta)} />
            </>}
          </>}
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Ver dados do login" onPress={() => setDetalhes(true)}
        style={{ position: 'absolute', left: 16, bottom: 20, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#122647', borderWidth: 1, borderColor: '#2C4470' }}>
        <Icone n="terminal" size={22} cor="#F2F5FA" />
      </Pressable>
      <Folha aberta={detalhes} fechar={() => setDetalhes(false)} titulo="Dados do login">
        <T v="mut">{diarioLogin().length ? diarioLogin().join('\n') : 'Nenhum registro ainda. Toque em entrar e os passos do login aparecem aqui.'}</T>
        <View style={{ height: 12 }} />
        <Botao titulo="Fechar" tipo="sec" onPress={() => setDetalhes(false)} />
      </Folha>
    </SafeAreaView>
  );
}

function Raiz() {
  const app = useApp(), { tema } = useTema();
  const [pilha, setPilha] = useState<Rota[]>([{ tela: 'inicio' }]);
  const [mesInicio, setMesInicio] = useState('');
  const [escolhendo, setEscolhendo] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const compacto = useWindowDimensions().width < 360;
  // com formulário alterado, pergunta antes de sair dele
  const seguir = (f: () => void) => sujo.v
    ? confirmar('Descartar o que você digitou?', 'As alterações desta tela não foram salvas.', () => { sujo.v = false; f(); }) : f();
  const nav = {
    ir: (r: Rota) => seguir(() => setPilha((p) => [...p, r])),
    aba: (tela: Rota['tela']) => seguir(() => setPilha([{ tela }])),
    voltar: () => seguir(() => setPilha((p) => (p.length > 1 ? p.slice(0, -1) : p))),
  };
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { 
      if (pilha.length > 1) { nav.voltar(); return true; }
      if (pilha[0].tela !== 'inicio') { nav.aba('inicio'); return true; }
      return false;
    });
    return () => h.remove();
  }, [pilha]);
  useEffect(() => { setPilha([{ tela: 'inicio' }]); }, [app.gestor, app.fase]);
  useAvisos((r) => setPilha(r.tela === 'inicio' ? [r] : [{ tela: 'inicio' }, r])); // depois da linha de cima: ela volta ao Início

  if (app.fase !== 'pronto') return <Entrada key={tema} />;
  const r = pilha[pilha.length - 1];
  definirTela(r.tela);
  const telas = { inicio: Inicio, dias: Dias, registro: Registro, metas: Metas, relatorios: Relatorios, motorista: Motorista, empresas: Empresas,
    empresa: EditarEmpresa, usuario: EditarUsuario, mais: Mais, config: Config, conta: Conta, quinzena: Quinzena, desempenho: MeuDesempenho, pendencias: Pendencias, pagamentos: Pagamentos, alertas: Alertas };
  const Tela = telas[r.tela] as React.ComponentType<any>;
  // mesmos itens, ícones e ordem do menu da versão web (contorno; preenchido quando ativo)
  type Aba = [Rota['tela'], string, React.ComponentProps<typeof Icone>['n'], React.ComponentProps<typeof Icone>['n']];
  const abas: Aba[] = app.gestor
    ? [['inicio', 'Início', 'casa', 'casa_f'], ['motorista', 'Motorista', 'foguete', 'foguete_f'], ['empresas', 'Empresas', 'empresas', 'empresas_f'], ['mais', 'Mais', 'mais', 'mais']]
    : [['inicio', 'Início', 'casa', 'casa_f'], ['dias', 'Dias', 'dias', 'dias_f'], ['relatorios', 'Relatórios', 'relatorios', 'relatorios_f'], ['metas', 'Meta', 'destino', 'destino_f']];
  const aba = ([tela, rotulo, ic, cheio]: Aba) => {
    const on = pilha[0].tela === tela;
    return (
      <Pressable key={tela} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => nav.aba(tela)} style={{ flex: 1, alignItems: 'center', gap: E.s1, paddingVertical: E.s3 }}>
        <Icone n={on ? cheio : ic} cor={on ? C.act : C.mut} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: on ? F.tb : F.tm, fontSize: 12, color: on ? C.act : C.mut }}>{rotulo}</Text>
      </Pressable>
    );
  };
  const hora = new Date(Date.now() - 3 * 3600e3).getUTCHours(); // horário de Brasília, como na web
  const saudacao = app.gestor ? 'Gestor' : hora < 12 ? 'Bom dia,' : hora < 18 ? 'Boa tarde,' : 'Boa noite,';
  const atual = app.hoje().slice(0, 7), mes = mesInicio || atual;
  const rotuloMes = `${nomeMes(mes)[0].toUpperCase()}${nomeMes(mes).slice(1, 3)} ${compacto ? mes.slice(2, 4) : mes.slice(0, 4)}`;
  // gestor: o mês fica sempre no cabeçalho (Início, Motorista, Empresas e Dias), como na web
  const comMes = app.gestor && ['inicio', 'motorista', 'empresas', 'dias'].includes(r.tela);
  const meses = [...new Set([atual, somaMes(atual, -1), mes, ...app.boot!.meses])].sort().reverse();
  const selo = (cor: string) => ({ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: cor } as const);
  const seloTxt = { fontFamily: F.tb, fontSize: 12, color: C.white } as const;
  const redondo = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#FFFFFF33', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Nav.Provider value={nav}>
      <View key={tema} style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style="light" />
        <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: C.deep, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: compacto ? E.s2 : E.s3, paddingHorizontal: compacto ? E.s3 : E.s4, paddingVertical: E.s3 }}>
            {pilha.length > 1
              ? <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={nav.voltar} style={{ width: 44, height: 44, justifyContent: 'center' }}><Icone n="voltar" cor={C.white} /></Pressable>
              : <Simbolo size={34} neg />}
            <View style={{ flex: 1, minWidth: 0, flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: F.t, color: C.onDark, fontSize: 13 }}>{saudacao}</Text>
              <Text numberOfLines={1} style={{ fontFamily: F.h, color: C.white, fontSize: 17 }}>{app.eu.nome}</Text>
            </View>
            {comMes ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Mês exibido: ${nomeMes(mes)}`} onPress={() => setEscolhendo(true)} style={{ flexDirection: 'row', flexShrink: 0, alignItems: 'center', gap: compacto ? 4 : 6, minHeight: 44, paddingHorizontal: compacto ? 10 : 14, borderRadius: 22, borderWidth: 1, borderColor: '#FFFFFF33' }}>
                <Text style={{ fontFamily: F.tb, fontSize: 13, color: C.white }}>{rotuloMes}</Text><Icone n="chevron_b" size={13} cor={C.white} />
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Conta" onPress={() => nav.ir({ tela: 'conta' })} style={redondo}><Icone n="usuario" cor={C.white} /></Pressable>
          </View>
          {app.offline || app.pend.length || app.recus.length || app.pausa ? (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: E.s2, paddingHorizontal: compacto ? E.s3 : E.s4, paddingBottom: E.s3 }}>
              {app.pausa === 'sessao' ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Sessão expirada. Toque para entrar de novo" onPress={() => app.carregar()} style={selo(C.warn)}>
                  <Text style={seloTxt}>Sessão expirada · entrar de novo</Text>
                </Pressable>
              ) : app.pausa ? (
                <View accessible style={selo(C.warn)}><Text style={seloTxt}>{app.pausa === 'inativo' ? 'Acesso desativado' : 'Acesso não liberado'} · envios guardados</Text></View>
              ) : null}
              {app.offline ? <View accessible style={selo('#FFFFFF33')}><Text style={seloTxt}>offline</Text></View> : null}
              {app.recus.length ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`${app.recus.length} envios recusados. Abrir o Início para resolver`} onPress={() => nav.aba('inicio')} style={selo(C.err)}>
                  <Text style={seloTxt}>{app.recus.length === 1 ? '1 envio recusado' : `${app.recus.length} envios recusados`} · resolver</Text>
                </Pressable>
              ) : null}
              {app.pend.length ? (
                <>
                  <View accessible style={selo('#FFFFFF33')}><Text style={seloTxt}>{app.pend.length === 1 ? '1 aguardando envio' : `${app.pend.length} aguardando envio`}</Text></View>
                  {app.pausa === 'sessao' ? null : (
                    <Pressable accessibilityRole="button" accessibilityLabel="Enviar agora" onPress={() => app.enviarAgora()} style={[selo(C.cyan), { backgroundColor: C.cyan }]}>
                      <Text style={[seloTxt, { color: C.deep }]}>Enviar agora</Text>
                    </Pressable>
                  )}
                </>
              ) : null}
            </View>
          ) : null}
        </SafeAreaView>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView key={pilha.length + JSON.stringify(r)} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: E.s4, gap: E.s4, paddingBottom: 40 }}
            refreshControl={<RefreshControl refreshing={atualizando} onRefresh={async () => { setAtualizando(true); await app.carregar(); setAtualizando(false); }} colors={[C.btn]} tintColor={C.act} />}>
            <Tela {...(r as any)} {...(app.gestor && ['inicio', 'motorista', 'empresas', 'dias'].includes(r.tela) ? { mes, onMes: setMesInicio } : {})} />
          </ScrollView>
        </KeyboardAvoidingView>
        <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: C.card }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.line }}>
            {abas.slice(0, 2).map(aba)}
            <Pressable accessibilityRole="button" accessibilityLabel="Registrar dia" onPress={() => nav.ir({ tela: 'registro' })}
              style={{ width: 56, height: 56, marginTop: -22, borderRadius: 16, backgroundColor: C.acao, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: C.acao, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } }}>
              <Icone n="mais_um" size={24} cor={C.white} />
            </Pressable>
            {abas.slice(2).map(aba)}
          </View>
        </SafeAreaView>
        <Folha aberta={escolhendo} fechar={() => setEscolhendo(false)} titulo="Mês exibido">
          {meses.map((m) => (
            <Pressable key={m} accessibilityRole="button" onPress={() => { setMesInicio(m); setEscolhendo(false); }} style={s.linha}>
              <Text style={{ fontFamily: m === mes ? F.tb : F.t, fontSize: 16, color: m === mes ? C.act : C.tx }}>{nomeMes(m)}</Text>
            </Pressable>
          ))}
        </Folha>
      </View>
    </Nav.Provider>
  );
}
