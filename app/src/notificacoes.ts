// Notificações do aparelho. Dois caminhos independentes:
//  - avisos do servidor (Firebase): só se o app foi compilado com o google-services.json (extra.push)
//  - lembrete de lançar o dia: agendado no próprio aparelho, sem servidor
// Nada aqui pode derrubar o app: o módulo nativo é carregado sob demanda e toda falha vira um resultado.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import { lerLembrete, type Lembrete } from './lembreteLogica';

type Mod = typeof import('expo-notifications');
let mod: Mod | null | undefined;
function N(): Mod | null {
  if (mod !== undefined) return mod;
  if (Platform.OS === 'web') return (mod = null);
  try {
    const m = require('expo-notifications') as Mod;
    m.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    mod = m;
  } catch { mod = null; }
  return mod;
}
export const COM_FIREBASE = Platform.OS !== 'ios' && !!(Constants.expoConfig?.extra as any)?.push;
const prazo = <X,>(p: Promise<X>, ms: number) => Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error('prazo')), ms))]);

/* permissão: os canais vêm antes, senão o Android 13+ não mostra o pedido */
async function canais(m: Mod) {
  if (Platform.OS !== 'android') return;
  await m.setNotificationChannelAsync('avisos', { name: 'Avisos do sistema', importance: m.AndroidImportance.HIGH });
  await m.setNotificationChannelAsync('lembretes', { name: 'Lembrete de lançar o dia', importance: m.AndroidImportance.HIGH });
}
export async function permitido(): Promise<boolean> {
  try { return !!(await N()?.getPermissionsAsync())?.granted; } catch { return false; }
}
// só é chamada no toque de quem quer ativar
export async function pedirPermissao(): Promise<boolean> {
  const m = N(); if (!m) return false;
  try {
    await canais(m);
    const p = await m.getPermissionsAsync();
    return p.granted || (p.canAskAgain !== false && (await m.requestPermissionsAsync()).granted);
  } catch { return false; }
}

/* avisos do servidor. A chave guarda o código deste aparelho; continua depois de Sair, para voltar ativo no próximo acesso */
const kAv = (u: string) => 'avisos_' + u, kLe = (u: string) => 'lembrete_' + u;
const DONO = 'avisos_dono'; // de quem são os avisos que chegam neste aparelho
export const avisosAtivos = async (u: string) => { try { return !!(await AsyncStorage.getItem(kAv(u))); } catch { return false; } };
let saindo: Promise<unknown> = Promise.resolve();
async function registrar(u: string) {
  const m = N(); if (!m || !COM_FIREBASE) throw new Error('sem_firebase');
  await saindo; // não deixa a retirada de uma saída recente apagar o registro novo
  const t = String((await prazo(m.getDevicePushTokenAsync(), 15000)).data);
  await api('POST', '/avisos', { tipo: 'fcm', destino: t });
  await AsyncStorage.multiSet([[kAv(u), t], [DONO, u]]);
}
export const ativarAvisos = registrar;
export async function desativarAvisos(u: string) {
  const t = await AsyncStorage.getItem(kAv(u));
  if (t) await api('DELETE', '/avisos', { destino: t });
  await AsyncStorage.removeItem(kAv(u));
}
// ao abrir: o código do aparelho pode ter mudado
export async function renovarAvisos(u: string) {
  try { if (COM_FIREBASE && (await avisosAtivos(u)) && (await permitido())) { await canais(N()!); await registrar(u); } } catch { /* tenta na próxima abertura */ }
}
// a sessão de uma pessoa venceu e outra entrou sem passar por Sair: o aparelho para de receber as mensagens da primeira
export async function soltarOutroDono(u: string) {
  try {
    const d = await AsyncStorage.getItem(DONO);
    if (!d || d === u) return;
    cancelarLembretes();
    if (await avisosAtivos(u)) return; // o registro de quem entrou troca o dono no servidor
    await prazo(N()?.unregisterForNotificationsAsync() ?? Promise.resolve(), 8000);
    await AsyncStorage.removeItem(DONO);
  } catch { /* tenta na próxima abertura */ }
}
export function aoSair(u: string) {
  const m = N();
  cancelarLembretes();
  saindo = (async () => {
    const t = await AsyncStorage.getItem(kAv(u));
    if (!t) return;
    // sem conexão com o servidor: anula o código do aparelho, para ele não receber avisos de quem saiu
    await prazo(api('DELETE', '/avisos', { destino: t }), 4000).catch(() => m && prazo(m.unregisterForNotificationsAsync(), 4000));
    await AsyncStorage.removeItem(DONO);
  })().catch(() => {});
}

/* lembrete local */
export const lerPrefLembrete = async (u: string): Promise<Lembrete> => { try { return lerLembrete(await AsyncStorage.getItem(kLe(u))); } catch { return lerLembrete(null); } };
export const gravarPrefLembrete = (u: string, l: Lembrete) => AsyncStorage.setItem(kLe(u), JSON.stringify(l));
let cadeia: Promise<unknown> = Promise.resolve(), marca = '';
const emOrdem = (f: () => Promise<unknown>) => { cadeia = cadeia.then(f, f).catch(() => { marca = ''; }); return cadeia; };
export const cancelarLembretes = () => emOrdem(async () => { marca = ''; await N()?.cancelAllScheduledNotificationsAsync(); });
// só os lembretes são agendados no aparelho: cancelar tudo e agendar de novo é seguro
export const agendarLembretes = (L: { data: string; em: number }[]) => emOrdem(async () => {
  const m = N(), nova = JSON.stringify(L);
  if (!m || nova === marca) return;
  await m.cancelAllScheduledNotificationsAsync();
  await canais(m);
  for (const x of L) await m.scheduleNotificationAsync({
    identifier: 'lembrete-' + x.data,
    content: { title: 'Lançar o dia', body: 'Você ainda não lançou o dia de hoje.', data: { ir: 'lancar' }, sound: true },
    trigger: { type: m.SchedulableTriggerInputTypes.DATE, date: x.em, channelId: 'lembretes' },
  });
  marca = nova;
});

/* toque na notificação: vale também para o que abriu o app fechado, e cada toque só uma vez */
export function assinarToque(f: (ir: string) => void): () => void {
  const m = N(); if (!m) return () => {};
  let ultimo = '';
  const usar = (r: any) => {
    try {
      if (!r) return;
      const q = r.notification?.request, id = `${q?.identifier}|${r.notification?.date}`;
      m.clearLastNotificationResponse();
      if (id === ultimo) return;
      ultimo = id;
      f(String(q?.content?.data?.ir || q?.trigger?.remoteMessage?.data?.ir || 'inicio'));
    } catch { /* abre no Início */ }
  };
  try {
    usar(m.getLastNotificationResponse());
    const s = m.addNotificationResponseReceivedListener(usar);
    return () => s.remove();
  } catch { return () => {}; }
}
