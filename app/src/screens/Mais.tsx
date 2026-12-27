// Menu "Mais" (gestor) e "Conta", como na versão web
import { versaoInstalada } from '../atualizacao';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { avisar, confirmar, useApp } from '../store';
import { useNav, type Rota } from '../nav';
import { Abas, Botao, Card, Icone, T, s } from '../ui';
import { C, E, F, type Tema } from '../theme';
import { useTema } from '../tema';
import { compartilharTexto } from '../arquivos';
import { dataBR } from '../format';
import { ICONES } from '../icones';
import CartaoNotificacoes from '../cartaoNotificacoes';

// menu em blocos com título: usado no "Mais" e em Configurações
export type ItemMenu = { icone: keyof typeof ICONES; titulo: string; sub: string; rota: Rota; aviso?: number };
export function Menu({ grupos }: { grupos: [string, ItemMenu[]][] }) {
  const nav = useNav();
  return (
    <>
      {grupos.map(([nome, itens]) => (
        <View key={nome} style={{ gap: E.s2 }}>
          <Text accessibilityRole="header" style={[s.rot, { fontFamily: F.tb, marginBottom: 0, paddingHorizontal: E.s1 }]}>{nome}</Text>
          <Card style={{ paddingVertical: 0, gap: 0 }}>
            {itens.map((it, i) => (
              <Pressable key={it.titulo} accessibilityRole="button" onPress={() => nav.ir(it.rota)} style={({ pressed }) => [s.linha, { minHeight: 68 }, i === itens.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
                <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: C.seg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icone n={it.icone} size={20} cor={C.act} />
                </View>
                <View style={{ flex: 1 }}><T v="b">{it.titulo}</T><T v="mut">{it.sub}</T></View>
                {it.aviso ? (
                  <View accessibilityLabel={`${it.aviso} aguardando`} style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: C.warnBg, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.tb, fontSize: 12, color: C.warnText }}>{it.aviso}</Text>
                  </View>
                ) : null}
                <Icone n="avancar" size={14} cor={C.mut} />
              </Pressable>
            ))}
          </Card>
        </View>
      ))}
    </>
  );
}

export function Mais() {
  const app = useApp();
  const pedidos = app.boot!.pedidos.filter((p) => p.status === 'aberto').length;
  return (
    <>
      <T v="h1">Mais</T>
      <Menu grupos={[
        ['Acompanhamento', [
          { icone: 'ideia', titulo: 'Alertas', sub: 'Resumo do dia, o que mudou e mensagens aos motoristas', rota: { tela: 'alertas' }, aviso: app.alertas.length },
          { icone: 'pendencias', titulo: 'Pendências', sub: 'Pedidos, dias para conferir e pagamentos a fazer', rota: { tela: 'pendencias' }, aviso: app.pendencias.total },
          { icone: 'carteira', titulo: 'Pagamentos', sub: 'O que falta pagar, o que vem a seguir e o que já foi pago', rota: { tela: 'pagamentos' } },
          { icone: 'dias', titulo: 'Dias', sub: 'Registros do mês: abrir, editar e excluir', rota: { tela: 'dias' } },
          { icone: 'relatorios', titulo: 'Relatórios', sub: 'PDF, Excel e planilha do período', rota: { tela: 'relatorios' } },
          { icone: 'cadeado', titulo: 'Fechamento da quinzena', sub: 'Uma linha por motorista: dias, pacotes, taxa, bônus e ganho', rota: { tela: 'quinzena' } },
        ]],
        ['Ajustes', [
          { icone: 'engrenagem', titulo: 'Configurações', sub: 'Fechamento, cadastros e backup', rota: { tela: 'config' }, aviso: pedidos },
        ]],
      ]} />
    </>
  );
}

// mesma limpeza da web: só datas válidas, categoria conhecida (senão "Outros"), no máximo 60 lançamentos por dia e valor até R$ 1.000.000
export const CATEGORIAS = ['Combustível', 'Alimentação', 'Manutenção', 'Pedágio / Estacionamento', 'Lavagem', 'Multa', 'Outros'];
export function limparDesp(d: unknown) {
  const out: Record<string, { cat: string; val: number }[]> = {};
  Object.entries((d && typeof d === 'object' ? d : {}) as Record<string, unknown>).forEach(([k, L]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(L)) return;
    const l = L.slice(0, 60).map((x: any) => ({ cat: CATEGORIAS.includes(x?.cat) ? x.cat : 'Outros', val: Math.min(1e6, +x?.val || 0) })).filter((x) => x.val > 0);
    if (l.length) out[k] = l;
  });
  return out;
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
      const d = limparDesp(j.d);
      if (!Object.keys(d).length) throw new Error();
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
        {u.motorista ? <T v="mut">Veículo: {u.veic || 'não informado'}{u.placa ? ` · placa ${u.placa}` : ''}</T> : null}
      </Card>
      {u.gestor && u.motorista ? (
        <Card><T v="b">Modo de uso</T>
          <Abas opcoes={[['g', 'Gestor'], ['m', 'Motorista']]} valor={app.modoMot ? 'm' : 'g'} onChange={(v) => app.trocarModo(v === 'm')} />
        </Card>
      ) : null}
      <CartaoNotificacoes />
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
            const lim = limparDesp(c.d);
            confirmar('Restaurar cópia automática', `Cópia de ${dataBR(c.em)}, com ${Object.keys(lim).length} dia(s). Ela substitui os dias correspondentes.`, async () => { await app.restaurarDesp(lim); avisar('Despesas restauradas'); });
          }} />
        </Card>
      ) : null}
      <Card>
        <T v="b">Tema</T>
        <Abas<Tema> opcoes={[['claro', 'Claro'], ['escuro', 'Escuro'], ['auto', 'Automático']]} valor={tema} onChange={mudar} />
        <T v="mut">Automático segue o tema do seu aparelho. A escolha vale neste aparelho.</T>
      </Card>
      <Botao tipo="perigo" titulo="Sair" onPress={() => confirmar('Sair', (app.pend.length ? 'Há envios pendentes, que ficam guardados neste aparelho. ' : '') + 'Para voltar, use "Acessar novamente" na tela de entrada.', app.sair)} />
      {versaoInstalada() ? <T v="mut" style={{ textAlign: 'center' }}>Versão {versaoInstalada()}</T> : null}
    </>
  );
}
