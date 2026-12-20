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
import { sujo, useTelaAtual } from './lembrar';
import { confirmar } from './store';

const RELEASES = 'https://github.com/bispoednaldo/spacelogistics/releases';
const INTERVALO = 10 * 60 * 1000;
type Versao = { versionCode: number; versionName: string; url: string; size: number; md5: string };

const ativo = Platform.OS === 'android' && !__DEV__;
export const versaoInstalada = () => Platform.OS === 'web' ? '' : `${Application.nativeApplicationVersion} (${Application.nativeBuildVersion})`;

async function buscar(): Promise<Versao | null> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  let v: Versao;
  try {
    const r = await fetch(`${RELEASES}/latest/download/version.json?t=${Date.now()}`, { signal: ctl.signal });
    if (!r.ok) return null;
    v = await r.json();
  } finally { clearTimeout(t); }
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
  const [semPermissao, setSemPermissao] = useState(false);
  const tela = useTelaAtual();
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

  const instalar = async () => {
    if (!nova || ocupado.current) return;
    ocupado.current = true;
    setErro(''); setSemPermissao(false);
    let etapa: 'rede' | 'md5' | 'instalar' = 'rede';
    try {
      const destino = new File(Paths.cache, `space-${nova.versionCode}.apk`);
      if (!conferido(destino, nova)) {
        setProgresso(0);
        await File.downloadFileAsync(nova.url, destino, {
          idempotent: true,
          onProgress: ({ bytesWritten }) => setProgresso(Math.min(99, Math.floor((bytesWritten / nova.size) * 100))),
        });
        etapa = 'md5';
        if (!conferido(destino, nova)) { destino.delete(); throw new Error('md5'); }
      }
      etapa = 'instalar';
      setProgresso(null);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: destino.contentUri, type: 'application/vnd.android.package-archive', flags: 1, // permissão de leitura
      });
    } catch (e: any) {
      const m = String(e?.message || e);
      if (etapa === 'instalar' && /permission|denied|security|unknown|install/i.test(m)) {
        setSemPermissao(true);
        setErro('O Android não deixou abrir o instalador. Permita "Instalar apps desconhecidos" para o Space Logistics e toque em Atualizar de novo.');
      } else if (etapa === 'md5') setErro('O arquivo baixado não confere com o publicado (verificação md5). Toque em Atualizar para baixar de novo.');
      else if (etapa === 'instalar') setErro('Não foi possível abrir o instalador. Toque em Atualizar de novo.');
      else setErro('Sem conexão para baixar a atualização. Confira a internet e toque em Atualizar de novo.');
    } finally {
      setProgresso(null);
      ocupado.current = false;
    }
  };
  // com formulário alterado, o app pode ser fechado pelo instalador: pergunta antes
  const atualizar = () => (sujo.v ? confirmar('Há um lançamento em andamento', 'Se atualizar, o que você digitou pode ser perdido. Atualizar mesmo assim?', instalar) : instalar());
  const abrirAjustes = () => IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', { data: `package:${Application.applicationId}` }).catch(() => setErro('Abra Ajustes › Apps › Space Logistics › Instalar apps desconhecidos.'));

  const formulario = ['registro', 'usuario', 'empresa'].includes(tela);
  if (!nova || nova.versionCode === depois || (formulario && !erro && progresso === null)) return null;
  const baixando = progresso !== null;
  return (
    <View accessibilityLiveRegion="polite" style={[s.card, { position: 'absolute', left: 16, right: 16, bottom: bottom + 80, gap: 4, elevation: 12, borderWidth: 2, borderColor: C.act, paddingVertical: 8 }]}>
      <T v="b">Atualização {nova.versionName}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Botao titulo={baixando ? `Baixando… ${progresso}%` : 'Atualizar'} rotulo={baixando ? `Baixando atualização, ${progresso}%` : 'Atualizar'} off={baixando} onPress={atualizar} style={{ minHeight: 44, paddingVertical: 4 }} /></View>
        <View style={{ flex: 1 }}><Botao titulo="Depois" tipo="sec" off={baixando} onPress={() => setDepois(nova.versionCode)} style={{ minHeight: 44, paddingVertical: 4 }} /></View>
      </View>
      {erro ? <T v="mut">{erro}</T> : null}
      {semPermissao ? <Botao titulo="Abrir ajustes de instalação" tipo="sec" onPress={abrirAjustes} /> : null}
    </View>
  );
}
