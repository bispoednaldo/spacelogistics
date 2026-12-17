import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { avisar, confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Campo, Card, Chips, Linha, SeletorMes, T, s } from '../ui';
import { dataBR, dbr, deBR, mascaraData, nomeMes } from '../format';
import { api, errMsg } from '../api';
import { compartilharTexto } from '../arquivos';

export function Mais() {
  const app = useApp(), nav = useNav();
  const importar = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    try {
      const a = r.assets[0];
      const j = JSON.parse(a.file ? await a.file.text() : await new File(a.uri).text());
      if (j.t !== 'despesas' || !j.d || typeof j.d !== 'object') throw new Error();
      const d: any = {};
      for (const [k, v] of Object.entries(j.d)) if (/^\d{4}-\d\d-\d\d$/.test(k) && Array.isArray(v)) d[k] = v.filter((x) => +x.val > 0).map((x) => ({ cat: String(x.cat), val: +x.val }));
      await app.restaurarDesp(d);
      avisar('Despesas restauradas', `${Object.keys(d).length} dia(s).`);
    } catch { avisar('Arquivo inválido', 'Escolha um backup de despesas.'); }
  };
  const item = (titulo: string, tela: Parameters<typeof nav.ir>[0]['tela'], sub?: string) => <Linha titulo={titulo} sub={sub} direita="›" onPress={() => nav.ir({ tela })} />;
  return (
    <>
      <T v="h1">Mais</T>
      <Card>
        {item('Relatórios', 'relatorios', 'PDF e CSV')}
        {app.gestor ? <>
          {item('Usuários', 'usuarios')}
          {item('Fechamento e liberações', 'fechamento')}
          {item('Histórico de alterações', 'historico')}
          <Linha titulo="Baixar backup" direita="›" onPress={async () => {
            try { await compartilharTexto(`backup-spacelogistics-${app.hoje()}.json`, JSON.stringify(await api('GET', '/backup')), 'application/json'); }
            catch (e) { avisar('Backup não gerado', errMsg(e)); }
          }} />
        </> : <>
          <Linha titulo="Guardar backup das despesas" direita="›" onPress={() => compartilharTexto(`despesas-${app.hoje()}.json`, JSON.stringify({ v: 1, t: 'despesas', d: app.desp }), 'application/json')} />
          <Linha titulo="Restaurar despesas" sub="Também lê o backup feito na versão web" direita="›" onPress={importar} />
        </>}
      </Card>
      {app.eu.gestor && app.eu.motorista ? <Card><T v="b">Modo de uso</T>
        <Chips opcoes={[['g', 'Gestor'], ['m', 'Motorista']]} valor={app.modoMot ? 'm' : 'g'} onChange={(v) => app.trocarModo(v === 'm')} /></Card> : null}
      <Botao tipo="perigo" titulo="Sair" onPress={() => confirmar('Sair', app.pend.length ? 'Há envios pendentes. Eles ficam guardados neste aparelho.' : 'Você precisará entrar de novo.', app.sair)} />
    </>
  );
}

export function Fechamento() {
  const app = useApp(), hoje = app.hoje();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [mot, setMot] = useState('*');
  const [escopo, setEscopo] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [data, setData] = useState(dataBR(app.ontem()));
  const F = app.boot!.fechamento, fechado = F.fechados.includes(mes);
  const abertos = app.boot!.pedidos.filter((p) => p.status === 'aberto');
  useEffect(() => { app.garantirMes(mes); }, [mes, app.boot]);
  // conferência antes de fechar
  const L = app.registros.filter((r) => r.data.startsWith(mes));
  const semReg = app.boot!.usuarios.filter((u) => u.motorista && u.ativo && !L.some((r) => r.mot === u.id)).map((u) => u.nome);
  const fechar = () => confirmar(fechado ? 'Reabrir mês' : 'Fechar mês',
    fechado ? nomeMes(mes) : `${nomeMes(mes)}: ${L.length} registros, ${L.reduce((a, r) => a + r.dia.fal, 0)} insucessos, ${abertos.filter((p) => p.data.startsWith(mes)).length} pedidos pendentes.${semReg.length ? ' Sem registro: ' + semReg.join(', ') + '.' : ''}`,
    () => app.acao('PUT', `/fechamento/${mes}`, { fechado: !fechado }));
  return (
    <>
      <T v="h1">Fechamento</T>
      {abertos.length ? <Card><T v="h2">Pedidos de liberação</T>{abertos.map((p) => (
        <View key={p.id} style={[s.linha, { flexDirection: 'column', alignItems: 'stretch' }]}>
          <T v="b">{app.nome(p.mot)} · {dbr(p.data)}</T><T v="mut">{p.motivo}</T>
          <View style={s.row}>
            <Botao titulo="Liberar" onPress={() => app.acao('POST', `/pedidos/${p.id}`, { acao: 'liberar' })} />
            <Botao tipo="perigo" titulo="Recusar" onPress={() => app.acao('POST', `/pedidos/${p.id}`, { acao: 'recusar' })} />
          </View>
        </View>))}</Card> : null}
      <Card>
        <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />
        <T>{fechado ? 'Mês fechado para os motoristas.' : 'Mês aberto.'}</T>
        <Botao titulo={fechado ? 'Reabrir mês' : 'Fechar mês'} onPress={fechar} />
      </Card>
      <Card>
        <T v="h2">Liberar edição (vale 7 dias)</T>
        <Chips opcoes={[['*', 'Todos'], ...app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome] as [string, string])]} valor={mot} onChange={setMot} />
        <Chips opcoes={[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']]} valor={escopo} onChange={setEscopo} />
        <Campo rotulo="Data de referência" value={data} onChangeText={(t) => setData(mascaraData(t))} keyboardType="number-pad" />
        <Botao titulo="Liberar" off={!deBR(data)} onPress={() => app.acao('POST', '/liberacoes', { mot, escopo, data: deBR(data) })} />
        {F.liberacoes.map((l) => <Linha key={l.id} titulo={l.mot === '*' ? 'Todos' : app.nome(l.mot)} sub={l.ini === l.fim ? dbr(l.ini) : `${dbr(l.ini)} a ${dbr(l.fim)}`}
          direita="Revogar" onPress={() => confirmar('Revogar liberação', 'O período volta a ficar bloqueado.', () => app.acao('DELETE', `/liberacoes/${l.id}`))} />)}
      </Card>
    </>
  );
}

export function Historico() {
  const [itens, setItens] = useState<any[]>([]);
  const [mais, setMais] = useState(false);
  const [msg, setMsg] = useState('Carregando…');
  const ler = async (antes?: number) => {
    try {
      const r = await api('GET', `/auditoria?limite=30${antes ? '&antes=' + antes : ''}`);
      setItens((x) => (antes ? [...x, ...r.itens] : r.itens)); setMais(r.mais); setMsg(r.itens.length || antes ? '' : 'Sem alterações registradas.');
    } catch (e) { setMsg(errMsg(e)); }
  };
  useEffect(() => { ler(); }, []);
  const quando = (t: string) => { const d = new Date(Date.parse(t.replace(' ', 'T') + 'Z') - 3 * 3600e3).toISOString(); return `${dbr(d)} ${d.slice(11, 16)}`; };
  return (
    <>
      <T v="h1">Histórico</T>
      <Card>
        {itens.map((i) => <Linha key={i.id} titulo={i.resumo} sub={`${i.por_nome} · ${quando(i.em)}`} />)}
        {msg ? <T v="mut">{msg}</T> : null}
      </Card>
      {mais ? <Botao tipo="sec" titulo="Carregar mais" onPress={() => ler(itens[itens.length - 1].id)} /> : null}
    </>
  );
}
