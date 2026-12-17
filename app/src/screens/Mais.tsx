// Menu "Mais" (gestor) e "Conta", como na versão web
import { versaoInstalada } from '../atualizacao';
import React from 'react';
import { Pressable, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { avisar, confirmar, useApp } from '../store';
import { useNav, type Rota } from '../nav';
import { Abas, Botao, Card, Icone, T, s } from '../ui';
import { C, type Tema } from '../theme';
import { useTema } from '../tema';
import { compartilharTexto } from '../arquivos';
import { dataBR } from '../format';
import { ICONES } from '../icones';

export function Mais() {
  const nav = useNav();
  const itens: [Rota['tela'], keyof typeof ICONES, string, string][] = [
    ['dias', 'dias', 'Dias', 'Registros do mês: abrir, editar e excluir'],
    ['relatorios', 'relatorios', 'Relatórios', 'PDF, Excel e planilha do período'],
    ['config', 'engrenagem', 'Configurações', 'Empresas, usuários, fechamento, histórico e backup'],
    ['conta', 'conta', 'Conta', 'Tema, perfil e sair'],
  ];
  return (
    <>
      <T v="h1">Mais</T>
      <Card>
        <View>
          {itens.map(([tela, ic, t, sub], i) => (
            <Pressable key={tela} accessibilityRole="button" onPress={() => nav.ir({ tela })} style={({ pressed }) => [s.linha, i === itens.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
              <Icone n={ic} />
              <View style={{ flex: 1 }}><T v="b">{t}</T><T v="mut">{sub}</T></View>
              <Icone n="avancar" size={14} cor={C.mut} />
            </Pressable>
          ))}
        </View>
      </Card>
    </>
  );
}

export function Conta() {
  const app = useApp(), { tema, mudar } = useTema(), u = app.eu;
  const importar = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    try {
      const a = r.assets[0];
      const j = JSON.parse(a.file ? await a.file.text() : await new File(a.uri).text());
      if (j.t !== 'despesas' || !j.d || typeof j.d !== 'object') throw new Error();
      const d: any = {};
      for (const [k, v] of Object.entries(j.d)) if (/^\d{4}-\d\d-\d\d$/.test(k) && Array.isArray(v)) d[k] = v.filter((x) => +x.val > 0).map((x) => ({ cat: String(x.cat), val: +x.val }));
      confirmar('Restaurar despesas', `${Object.keys(d).length} dia(s) do arquivo substituem os do aparelho.`, async () => { await app.restaurarDesp(d); avisar('Despesas restauradas'); });
    } catch { avisar('Arquivo inválido', 'Escolha um backup de despesas.'); }
  };
  const nDias = Object.keys(app.desp).length;
  return (
    <>
      <T v="h1">Conta</T>
      <Card>
        <T v="b">{u.nome}</T>
        {u.email ? <T v="mut">{u.email}</T> : null}
        <T v="mut">Perfil: {[u.gestor && 'Gestor', u.motorista && 'Motorista'].filter(Boolean).join(' e ')}</T>
      </Card>
      {u.gestor && u.motorista ? (
        <Card><T v="b">Modo de uso</T>
          <Abas opcoes={[['g', 'Gestor'], ['m', 'Motorista']]} valor={app.modoMot ? 'm' : 'g'} onChange={(v) => app.trocarModo(v === 'm')} />
        </Card>
      ) : null}
      {!app.gestor ? (
        <Card>
          <T v="b">Despesas deste aparelho</T>
          <T v="mut">Suas despesas ficam só neste aparelho: não vão para o servidor e o gestor não as vê. Para não perder tudo se trocar de aparelho, guarde um arquivo de backup de vez em quando.</T>
          <T v="mut">{nDias ? `${nDias} dia(s) com despesas guardadas.` : 'Nenhuma despesa guardada ainda.'}</T>
          <Botao tipo="sec" titulo="Baixar backup" onPress={() => compartilharTexto(`despesas-${app.hoje()}.json`, JSON.stringify({ v: 1, t: 'despesas', d: app.desp }), 'application/json')} />
          <Botao tipo="sec" titulo="Restaurar backup" onPress={importar} />
          <Botao tipo="sec" titulo="Restaurar cópia automática" onPress={async () => {
            const c = await app.copiaDesp();
            if (!c) return avisar('Ainda não há cópia automática', 'Ela é feita uma vez por semana, quando as despesas mudam.');
            confirmar('Restaurar cópia automática', `Cópia de ${dataBR(c.em)}, com ${Object.keys(c.d).length} dia(s). Ela substitui os dias correspondentes.`, async () => { await app.restaurarDesp(c.d); avisar('Despesas restauradas'); });
          }} />
        </Card>
      ) : null}
      <Card>
        <T v="b">Tema</T>
        <Abas<Tema> opcoes={[['claro', 'Claro'], ['escuro', 'Escuro'], ['auto', 'Automático']]} valor={tema} onChange={mudar} />
        <T v="mut">Automático segue o tema do seu aparelho. A escolha vale neste aparelho.</T>
      </Card>
      <Botao tipo="perigo" titulo="Sair" onPress={() => confirmar('Sair', (app.pend.length ? 'Há envios pendentes, que ficam guardados neste aparelho. ' : '') + 'Vai abrir uma página para encerrar a sessão (também na web); depois toque no X para voltar.', app.sair)} />
      {versaoInstalada() ? <T v="mut" style={{ textAlign: 'center' }}>Versão {versaoInstalada()}</T> : null}
    </>
  );
}
