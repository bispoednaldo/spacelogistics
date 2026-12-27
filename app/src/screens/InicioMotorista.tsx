// Início do motorista: só o do dia a dia (rota, quanto vai receber e meta do mês). O resto está em "Meu desempenho"
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import CALC, { type PagamentoItem } from '../calc';
import { confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Card, Discreto, Icone, Selo, T, TI, s } from '../ui';
import { cap, Previsto } from './Pagamentos';
import { C, E } from '../theme';
import { brl, diaDoInstante, somaMes } from '../format';
import { fmtH, plural, somar } from '../stats';
import { Destaque } from '../secoes';
import { AvisosEnvio } from '../avisosEnvio';
import { CartaoAlertas } from './Alertas';
import { encerrarRota, estadoRota, iniciarRota, minutosDe, rotaLonga } from '../rotaAtual';

// redesenha a cada minuto e ao voltar para o app (o tempo é sempre calculado pelo horário de início)
function useMinuto(ligado: boolean) {
  const [, f] = useState(0);
  useEffect(() => {
    if (!ligado) return;
    const bate = () => f((n) => n + 1), t = setInterval(bate, 20000);
    const a = AppState.addEventListener('change', (e) => { if (e === 'active') bate(); });
    return () => { clearInterval(t); a.remove(); };
  }, [ligado]);
}

function CartaoRota() {
  const app = useApp(), nav = useNav(), hoje = app.hoje(), r = app.rota, est = estadoRota(r);
  useMinuto(est === 'andamento');
  const doHoje = app.registros.filter((x) => x.data === hoje), hj = somar(doHoje), temEmp = app.empresas.length > 0;
  const iniciar = () => app.salvarRota(iniciarRota(app.agora()));
  const lancar = (x: { data: string; ini: string; fim: string }) => nav.ir({ tela: 'registro', rota: x });
  if (r && est === 'andamento') {
    const min = minutosDe(r, app.agora());
    return (
      <Card style={{ borderColor: C.act, borderWidth: 2 }}>
        <TI n="relogio" size={18} cor={C.act} style={{ fontSize: 16 }}>Rota em andamento</TI>
        <T v="h2">Desde {r.ini} · {fmtH(min / 60)}</T>
        {rotaLonga(r, app.agora()) ? <T cor={C.warnText}>Aberta há mais de 16 h. Confira o término ao encerrar.</T> : null}
        <Botao tipo="acao" icone="parar" titulo="Encerrar rota" onPress={async () => {
          const f = encerrarRota(r, app.agora());
          if (await app.salvarRota(f)) lancar({ data: f.data, ini: f.ini, fim: f.fim! });
        }} />
        <Discreto titulo="Cancelar rota" onPress={() => confirmar('Cancelar a rota?', 'O horário de início anotado será apagado.', () => { app.salvarRota(null); }, 'Cancelar rota')} />
      </Card>
    );
  }
  if (r && r.fim) return (
    <Card style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
      <T v="h2">Rota encerrada: {r.ini} às {r.fim}</T>
      <T>Falta lançar os pacotes.</T>
      <Botao tipo="acao" titulo="Lançar pacotes" onPress={() => lancar({ data: r.data, ini: r.ini, fim: r.fim! })} />
      <Discreto titulo="Descartar" rotulo="Descartar a rota encerrada" onPress={() => confirmar('Descartar a rota?', 'Os horários anotados serão apagados.', () => { app.salvarRota(null); }, 'Descartar')} />
    </Card>
  );
  if (doHoje.length) return (
    <Card>
      <T v="b" style={{ fontSize: 17 }}>Hoje: {plural(hj.ent, 'pacote', 'pacotes')} · {brl(hj.liq)} líquidos</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: E.s2 }}>
        <Botao tipo="sec" titulo="Abrir" rotulo="Abrir o registro de hoje" style={{ flexGrow: 1 }} onPress={() => nav.ir({ tela: 'registro', data: doHoje[0].data, mot: doHoje[0].mot })} />
        {temEmp ? <Botao tipo="acao" icone="iniciar" titulo="Iniciar outra rota" style={{ flexGrow: 2 }} onPress={iniciar} /> : null}
      </View>
    </Card>
  );
  if (!temEmp) return <Card><T v="b">Hoje ainda sem registro</T><T v="mut">Nenhuma empresa liberada. Fale com o gestor.</T></Card>;
  return (
    <Card>
      <T v="h2">Pronto para sair?</T>
      <T v="mut">Toque ao começar a rota: o horário de início fica anotado.</T>
      <Botao tipo="acao" icone="iniciar" titulo="Iniciar rota" onPress={iniciar} />
      <Botao tipo="sec" titulo="Lançar sem cronômetro" onPress={() => nav.ir({ tela: 'registro' })} />
    </Card>
  );
}

const MAX = 6; // períodos em aberto no cartão; o resto vira uma linha só
function AReceber() {
  const app = useApp(), L = app.pagLista, falta = L.filter((p) => !p.pago), pagos = L.filter((p) => p.pago).sort((a, b) => (a.em < b.em ? 1 : -1)).slice(0, 3), resto = falta.slice(MAX);
  const soma = (X: PagamentoItem[]) => X.reduce((a, p) => a + p.falta, 0);
  const linha = (p: PagamentoItem) => {
    const dia = p.pago ? diaDoInstante(p.em) : '';
    return (
      <View key={p.emp + p.ini} style={{ flexDirection: 'row', alignItems: 'center', gap: E.s3, borderTopWidth: 1, borderTopColor: C.line, paddingTop: E.s3 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="b">{p.nome}</T>
          <T v="mut">{cap(CALC.nomePeriodo(p.ini, p.fim))}{p.aberto && !p.pago ? ' · em andamento' : ''}</T>
          {!p.aberto || p.pago ? <Selo n={p.pago ? 'check' : null} ok={p.pago}>{p.pago ? (dia ? `Pago em ${dia}` : 'Pago') : 'A receber'}</Selo> : null}
          <Previsto p={p} />
          {!p.pago && p.ger - p.falta >= 0.005 ? <T v="mut">Já pagos: {brl(p.ger - p.falta)}</T> : null}
        </View>
        <T v="b" style={{ fontSize: 16 }}>{brl(p.pago ? p.valor : p.falta)}</T>
      </View>
    );
  };
  return (
    <Card>
      <TI n="carteira" size={16} cor={C.tx}>A receber</TI>
      <T v="big" style={{ fontSize: 32 }}>{brl(soma(falta))}</T>
      {falta.slice(0, MAX).map(linha)}
      {resto.length ? <T v="mut">E mais {plural(resto.length, 'período', 'períodos')}: {brl(soma(resto))}</T> : null}
      {pagos.map(linha)}
      {L.length ? null : <T v="mut">Nada lançado nas últimas semanas.</T>}
      <T v="mut">Ganho bruto: pacotes, valor fixo e bônus.</T>
    </Card>
  );
}

export default function InicioMotorista() {
  const app = useApp(), nav = useNav(), mes = app.hoje().slice(0, 7), meta = app.meta?.mes || 0;
  useEffect(() => { app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  const x = somar(app.registros.filter((r) => r.data.startsWith(mes)));
  return (
    <>
      <AvisosEnvio />
      <CartaoRota />
      <CartaoAlertas />
      <AReceber />
      <Destaque rotulo="Líquido no mês" mes={mes} atual={x} anteriores={app.registros} campo="liq" anel={meta > 0 ? x.liq / meta : undefined} />
      <Card style={{ paddingVertical: 0 }}>
        <Pressable accessibilityRole="button" onPress={() => nav.ir({ tela: 'desempenho' })} style={({ pressed }) => [s.linha, { minHeight: 68, borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: C.seg, alignItems: 'center', justifyContent: 'center' }}><Icone n="relatorios" size={20} cor={C.act} /></View>
          <View style={{ flex: 1 }}><T v="b">Meu desempenho</T><T v="mut">Calendário, indicadores, quinzenas e comparações</T></View>
          <Icone n="avancar" size={14} cor={C.mut} />
        </Pressable>
      </Card>
    </>
  );
}
