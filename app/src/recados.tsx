// Mensagens do gestor para os motoristas (tela Alertas): escrever, ver quem leu e, para o motorista, ler
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { confirmar, useApp } from './store';
import { Botao, Campo, Card, Discreto, Icone, T, TI } from './ui';
import { C, E } from './theme';
import type { Recado, RecadoEnviado } from './types';

const MAX = 300;
type App = ReturnType<typeof useApp>;
export const recadosNovos = (app: App): Recado[] => (!app.gestor && app.eu.motorista ? (app.boot!.recados || []).filter((r) => !r.lido) : []);
// data e hora de Brasília: "21/12 às 23:50"
const quando = (t: string) => { const d = new Date(Date.parse(t.replace(' ', 'T') + 'Z') - 3 * 3600e3); if (isNaN(+d)) return ''; const s = d.toISOString(); return `${s.slice(8, 10)}/${s.slice(5, 7)} às ${s.slice(11, 16)}`; };
const juntar = (L: string[]) => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} e ${L[L.length - 1]}`);

export function CartaoRecado({ r }: { r: Recado }) {
  const app = useApp();
  return (
    <>
      <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}><Icone n="recado" size={18} cor={C.act} /><T v="b" style={{ flex: 1, fontSize: 16 }}>Mensagem de {r.de}</T></View>
      <T>{r.texto}</T>
      <T v="mut">{quando(r.em)}</T>
      <Botao titulo="Entendi" onPress={() => app.lerRecado(r.id)} />
    </>
  );
}
export function RecadosLidos() {
  const app = useApp(), L = (app.boot!.recados || []).filter((r) => r.lido).slice(0, 5);
  if (!L.length) return null;
  return (
    <Card>
      <T v="b" style={{ fontSize: 16 }}>Mensagens já lidas</T>
      {L.map((r) => <View key={r.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3, gap: E.s1 }}><T>{r.texto}</T><T v="mut">{r.de} · {quando(r.em)}</T></View>)}
    </Card>
  );
}
// o texto continua aqui se a pessoa sair da tela sem enviar
const rascunho = { u: '', texto: '', fora: [] as string[] };
export function EnviarRecado() {
  const app = useApp(), M = app.boot!.usuarios.filter((u) => u.motorista && u.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (rascunho.u !== app.eu.id) Object.assign(rascunho, { u: app.eu.id, texto: '', fora: [] });
  const [texto, setTexto] = useState(rascunho.texto), [fora, setFora] = useState<string[]>(rascunho.fora); // fora: quem NÃO recebe
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [indo, setIndo] = useState(false);
  const id = useRef(''); // o mesmo envio repetido não duplica
  if (!M.length) return null;
  const escreve = (t: string) => { rascunho.texto = t; id.current = ''; setTexto(t); setMsg(null); };
  const escolhe = (f: string[]) => { const n = M.every((m) => f.includes(m.id)) ? [] : f; rascunho.fora = n; id.current = ''; setFora(n); setMsg(null); };
  const para = M.filter((m) => !fora.includes(m.id)), todos = para.length === M.length;
  const enviar = async () => {
    setMsg(null); setIndo(true); id.current ||= Crypto.randomUUID();
    const r = await app.enviarRecado(id.current, para.map((m) => m.id), texto); setIndo(false);
    if (!r.ok) return setMsg({ ok: false, t: r.msg || 'Não foi possível enviar.' });
    const s = r.semAviso.map(app.nome); escreve('');
    setMsg({ ok: true, t: 'Alerta enviado.' + (s.length ? ` ${juntar(s)} ${s.length > 1 ? 'vão ver ao abrir o app: não têm' : 'vai ver ao abrir o app: não tem'} notificações ativas.` : '') });
  };
  const leitura = (r: RecadoEnviado) => {
    const l = r.para.filter((p) => p.lido).length;
    return r.para.length === 1 ? `${app.nome(r.para[0].mot)} · ${l ? 'Lida' : 'Ainda não lida'}` : l === r.para.length ? `Lida pelos ${l} motoristas` : `Lida por ${l} de ${r.para.length} motoristas`;
  };
  const chip = (k: string, t: string, on: boolean, f: () => void) => <Botao key={k} tipo={on ? 'primario' : 'sec'} titulo={t} rotulo={`${t}, ${on ? 'recebe' : 'não recebe'}`} style={{ borderRadius: 999 }} onPress={f} />;
  return (
    <Card>
      <TI n="recado" size={18} style={{ fontSize: 16 }}>Enviar alerta aos motoristas</TI>
      {M.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 }}>
          {chip('todos', 'Todos', todos, () => escolhe([]))}
          {M.map((m) => chip(m.id, m.nome, !todos && !fora.includes(m.id), () => escolhe(todos ? M.filter((x) => x.id !== m.id).map((x) => x.id) : fora.includes(m.id) ? fora.filter((x) => x !== m.id) : [...fora, m.id])))}
        </View>
      ) : <T v="mut">Para {M[0].nome}</T>}
      <View style={{ gap: E.s1 }}>
        <Campo rotulo="Mensagem" value={texto} onChangeText={escreve} multiline maxLength={MAX} textAlignVertical="top" />
        <View style={{ flexDirection: 'row', gap: E.s3 }}><T v="mut" style={{ flex: 1 }}>Aparece na tela bloqueada do celular. Evite valores e dados pessoais.</T><T v="mut">{texto.length}/{MAX}</T></View>
      </View>
      {msg ? <View accessibilityLiveRegion="polite"><TI n={msg.ok ? 'check' : 'alerta'} cor={msg.ok ? C.okText : C.errText}>{msg.t}</TI></View> : null}
      <Botao titulo={indo ? 'Enviando…' : 'Enviar alerta'} off={indo || !texto.trim()} onPress={enviar} />
      {(app.boot!.recadosEnviados || []).slice(0, 5).map((r) => (
        <View key={r.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3, flexDirection: 'row', gap: E.s2 }}>
          <View style={{ flex: 1, gap: E.s1 }}><T>{r.texto}</T><T v="mut">{quando(r.em)} · {leitura(r)}</T></View>
          <Discreto titulo="Apagar" rotulo={`Apagar a mensagem de ${quando(r.em)}`} cor={C.errText} onPress={() => confirmar('Apagar esta mensagem?', 'Ela some da tela dos motoristas.', () => { app.apagarRecado(r.id); }, 'Apagar')} />
        </View>
      ))}
    </Card>
  );
}
