// Cartão "Notificações" da tela Conta: avisos do servidor e, para o motorista, o lembrete de lançar o dia
import React, { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { useApp } from './store';
import { api, errMsg } from './api';
import { Botao, Card, Chips, T, TI } from './ui';
import { C, E } from './theme';
import { HORAS } from './lembreteLogica';
import { ativarAvisos, avisosAtivos, COM_FIREBASE, desativarAvisos, pedirPermissao, permitido } from './notificacoes';
import { salvarLembrete, useLembrete } from './avisosApp';

const BLOQ = 'As notificações estão bloqueadas neste aparelho. Libere nas configurações.';
export default function CartaoNotificacoes() {
  const app = useApp(), u = app.eu.id, G = app.gestor, l = useLembrete(u);
  const [servidor, setServidor] = useState<boolean | null>(null); // null: ainda não se sabe
  const [ativo, setAtivo] = useState(false), [bloq, setBloq] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    avisosAtivos(u).then((a) => vivo && setAtivo(a));
    if (COM_FIREBASE) api('GET', '/avisos').then((r) => vivo && setServidor(!!r.app), () => {});
    return () => { vivo = false; };
  }, [u]);
  // ativo no app, mas bloqueado depois nas configurações do aparelho
  useEffect(() => { if (ativo || l?.on) permitido().then((p) => setBloq(!p)); }, [ativo, l?.on]);
  const pedir = async () => { const p = await pedirPermissao(); setBloq(!p); return p; };
  const fazer = async (f: () => Promise<unknown>, feito: string) => {
    setMsg(null);
    try { await f(); setMsg({ ok: true, t: feito }); return true; }
    catch (e: any) { setMsg({ ok: false, t: e?.name === 'Error' && !e?.tipo ? 'Não foi possível concluir. Tente de novo.' : errMsg(e) }); return false; }
  };
  const semEnvio = !COM_FIREBASE || servidor === false;
  return (
    <Card>
      <TI n="sino" size={16}>Notificações</TI>
      {bloq ? <TI n="alerta" v="t" cor={C.warnText}>{BLOQ}</TI> : null}
      {semEnvio ? <T v="mut">{G ? 'O envio para o app ainda não está configurado.' : 'Os avisos do gestor ainda não estão configurados.'}</T> : <>
        <T v="mut">{G ? 'Receba um aviso quando chegar um pedido de liberação.' : 'Receba um aviso quando o gestor mandar uma mensagem, responder um pedido seu ou marcar a sua quinzena como paga.'}</T>
        {ativo ? <>
          <Botao tipo="sec" titulo="Enviar um teste" onPress={() => fazer(async () => { if (!(await api('POST', '/avisos/teste')).ok) throw new Error('falha'); }, 'Teste enviado.')} />
          <Botao tipo="sec" titulo="Desativar neste aparelho" onPress={async () => { if (await fazer(() => desativarAvisos(u), 'Notificações desativadas.')) setAtivo(false); }} />
        </> : <Botao titulo="Ativar neste aparelho" onPress={async () => { if ((await pedir()) && (await fazer(() => ativarAvisos(u), 'Notificações ativadas.'))) setAtivo(true); }} />}
      </>}
      {msg ? <View accessibilityLiveRegion="polite"><TI n={msg.ok ? 'check' : 'alerta'} cor={msg.ok ? C.okText : C.errText}>{msg.t}</TI></View> : null}
      {!G && app.eu.motorista && l ? (
        <View style={{ gap: E.s2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}>
          <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: E.s3 }}>
            <View style={{ flex: 1 }}><T v="b">Lembrar de lançar o dia</T><T v="mut">Só nos dias em que você costuma trabalhar e ainda não lançou.</T></View>
            <Switch accessibilityLabel="Lembrar de lançar o dia" value={l.on} trackColor={{ false: C.ctl, true: C.btn }} thumbColor={C.white} hitSlop={12}
              onValueChange={async (on) => { if (!on || (await pedir())) await salvarLembrete(u, { ...l, on }); }} />
          </View>
          {l.on ? <Chips opcoes={HORAS.map((h) => [h, h] as [string, string])} valor={l.hora} onChange={(hora) => salvarLembrete(u, { ...l, hora })} /> : null}
        </View>
      ) : null}
    </Card>
  );
}
