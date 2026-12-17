// Atualização do app fora da loja: avisa que há versão nova, baixa o APK publicado no GitHub
// e abre o instalador do Android. A confirmação de instalar é do próprio Android.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import { File, Paths } from 'expo-file-system';
import { Botao, T, s } from './ui';
import { C } from './theme';

const RELEASES = 'https://github.com/bispoednaldo/spacelogistics/releases';
const INTERVALO = 10 * 60 * 1000;
type Versao = { versionCode: number; versionName: string; url: string; size: number; md5: string };

const ativo = Platform.OS === 'android' && !__DEV__;
export const versaoInstalada = () => Platform.OS === 'web' ? '' : `${Application.nativeApplicationVersion} (${Application.nativeBuildVersion})`;

async function buscar(): Promise<Versao | null> {
  const r = await fetch(`${RELEASES}/latest/download/version.json?t=${Date.now()}`);
  if (!r.ok) return null;
  const v: Versao = await r.json();
  const nova = v.versionCode > Number(Application.nativeBuildVersion) && String(v.url).startsWith(`${RELEASES}/download/`);
  return nova ? v : null;
}
const conferido = (f: File, v: Versao) => f.exists && f.size === v.size && f.md5 === v.md5;

export default function Atualizacao() {
  const { bottom } = useSafeAreaInsets();
  const [nova, setNova] = useState<Versao | null>(null);
  const [depois, setDepois] = useState(0);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState('');
  const ultima = useRef(0);
  const ocupado = useRef(false);

  const verificar = useCallback(async () => {
    if (!ativo || Date.now() - ultima.current < INTERVALO) return;
    ultima.current = Date.now();
    try { setNova(await buscar()); } catch { ultima.current = 0; } // sem rede: tenta na próxima vez
  }, []);
  useEffect(() => {
    verificar();
    const h = AppState.addEventListener('change', (e) => { if (e === 'active') verificar(); });
    return () => h.remove();
  }, [verificar]);

  const atualizar = async () => {
    if (!nova || ocupado.current) return;
    ocupado.current = true;
    setErro('');
    try {
      const destino = new File(Paths.cache, `space-${nova.versionCode}.apk`);
      if (!conferido(destino, nova)) {
        setProgresso(0);
        await File.downloadFileAsync(nova.url, destino, {
          idempotent: true,
          onProgress: ({ bytesWritten }) => setProgresso(Math.min(99, Math.floor((bytesWritten / nova.size) * 100))),
        });
        if (!conferido(destino, nova)) { destino.delete(); throw new Error('incompleto'); }
      }
      setProgresso(null);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: destino.contentUri, type: 'application/vnd.android.package-archive', flags: 1, // permissão de leitura
      });
    } catch {
      setErro('Não foi possível atualizar. Confira a internet e toque em Atualizar de novo.');
    } finally {
      setProgresso(null);
      ocupado.current = false;
    }
  };

  if (!nova || nova.versionCode === depois) return null;
  const baixando = progresso !== null;
  return (
    <View accessibilityLiveRegion="polite" style={[s.card, { position: 'absolute', left: 16, right: 16, bottom: bottom + 96, gap: 8, elevation: 12, borderWidth: 2, borderColor: C.act }]}>
      <T v="b">Atualização disponível</T>
      <T v="mut">Versão {nova.versionName}. O app baixa e abre o instalador; toque em Instalar. Seus dados são mantidos.</T>
      {erro ? <T v="mut">{erro}</T> : null}
      <Botao titulo={baixando ? `Baixando… ${progresso}%` : 'Atualizar agora'} off={baixando} onPress={atualizar} />
      {baixando ? null : <Botao titulo="Depois" tipo="sec" onPress={() => setDepois(nova.versionCode)} />}
    </View>
  );
}
