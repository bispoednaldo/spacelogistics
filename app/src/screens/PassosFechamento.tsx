// Fechamento guiado: conferir, pagar, enviar os PDFs e fechar o mês. Fica no topo do Fechamento da quinzena
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Card, Discreto, Icone, Marca, T, TI } from '../ui';
import { C, E, F } from '../theme';
import { brl, dbr } from '../format';
import { plural } from '../stats';
import { pedirFechamento } from './Config';

type Linha = { id: string; nome: string; ger: number; pago: boolean };
type P = { mes: string; q: 1 | 2; ini: string; fim: string; linhas: Linha[]; abrirPagar: boolean; pdf: (id: string, ger: number) => Promise<boolean> };

const Passo = ({ n, titulo, feito, children }: { n: number; titulo: string; feito: boolean; children: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: E.s3, borderTopWidth: n > 1 ? 1 : 0, borderTopColor: C.line, paddingTop: n > 1 ? E.s3 : 0 }}>
    <View accessible accessibilityLabel={`Passo ${n}, ${feito ? 'feito' : 'a fazer'}`} style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
      {feito ? <Icone n="feito" size={24} cor={C.ok} /> : (
        <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: C.ctl, alignItems: 'center', justifyContent: 'center' }}>
          <Text allowFontScaling={false} style={{ fontFamily: F.tb, fontSize: 13, color: C.tx }}>{n}</Text>
        </View>
      )}
    </View>
    <View style={{ flex: 1, gap: E.s2 }}><T v="b">{titulo}</T>{children}</View>
  </View>
);

export default function PassosFechamento({ mes, q, ini, fim, linhas, abrirPagar, pdf }: P) {
  const app = useApp(), nav = useNav(), hoje = app.hoje();
  const [aberto, setAberto] = useState<'' | 'pagar' | 'pdf'>(abrirPagar ? 'pagar' : '');
  const [fora, setFora] = useState<string[]>([]); // desmarcados: a seleção começa com todos
  const [erro, setErro] = useState(''), [msg, setMsg] = useState('');
  const chave = `pdfs_${app.eu.id}_${mes}_${q}`;
  const [enviados, setEnviados] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(chave).then((t) => { const L = JSON.parse(t || '[]'); if (Array.isArray(L)) setEnviados(L.map(String)); }).catch(() => { /* sem a marca, só mostra "Enviar PDF" */ }); }, [chave]);

  const dentro = (k: string) => k >= ini && k <= fim, G = app.pendencias;
  const nConf = G.pedidos.filter((p) => dentro(p.data)).length + G.conferir.filter((c) => dentro(c.data)).length;
  const aPagar = linhas.filter((l) => !l.pago), soma = (L: Linha[]) => L.reduce((a, l) => a + l.ger, 0);
  const sel = aPagar.filter((l) => !fora.includes(l.id)), todos = sel.length === aPagar.length;
  const nEnv = linhas.filter((l) => enviados.includes(l.id)).length;
  const correndo = fim >= hoje, aviso = `Esta quinzena termina em ${dbr(fim)}. Os valores ainda podem mudar.`;
  const comMes = q === 2 && fim < hoje, nMes = G.pagar.filter((p) => p.mes === mes).length, fechado = app.boot!.fechamento.fechados.includes(mes);

  const pagar = async () => {
    setErro(''); setMsg('');
    const n = sel.length, r = await app.pagarVarios(mes, q, sel.map((l) => l.id));
    if (!r.ok) return setErro(r.msg || 'Não foi possível concluir.');
    setMsg(r.marcados < n ? `${plural(r.marcados, 'marcado', 'marcados')}. Os outros já estavam pagos.` : `${plural(n, 'pagamento marcado', 'pagamentos marcados')}.`);
    setFora([]); setAberto('');
  };
  const enviar = async (l: Linha) => {
    if (!(await pdf(l.id, l.ger))) return;
    setEnviados((L) => {
      const n = [...new Set([...L, l.id])];
      AsyncStorage.setItem(chave, JSON.stringify(n)).catch(() => { /* a marca é só um lembrete */ });
      return n;
    });
  };
  const abrir = (x: 'pagar' | 'pdf') => { setErro(''); setMsg(''); setFora([]); setAberto((a) => (a === x ? '' : x)); };

  return (
    <Card>
      <T v="h2">Passos do fechamento</T>
      {correndo ? <TI n="alerta" v="t" cor={C.warnText}>{aviso}</TI> : null}

      <Passo n={1} titulo="Conferir os dias" feito={!nConf}>
        {nConf ? <>
          <T v="mut">{plural(nConf, 'pendência', 'pendências')} nesta quinzena</T>
          <Botao tipo="sec" titulo="Ver pendências" onPress={() => nav.ir({ tela: 'pendencias' })} />
        </> : <T v="mut">Nada para conferir.</T>}
      </Passo>

      <Passo n={2} titulo="Marcar os pagamentos" feito={!aPagar.length}>
        <T v="mut">{aPagar.length ? `${linhas.length - aPagar.length} de ${linhas.length} pagos · ${brl(soma(aPagar))} a pagar` : 'Todos pagos.'}</T>
        {msg ? <View accessibilityLiveRegion="polite"><TI n="check" cor={C.okText}>{msg}</TI></View> : null}
        {aPagar.length && aberto !== 'pagar' ? <Botao tipo="sec" titulo="Pagar vários" onPress={() => abrir('pagar')} /> : null}
        {aPagar.length && aberto === 'pagar' ? (
          <View style={{ gap: E.s2 }}>
            <T v="mut">Vale o ganho bruto de cada um. Para informar outro valor, marque o motorista separadamente.</T>
            {correndo ? <T cor={C.warnText}>{aviso}</T> : null}
            <View style={{ alignItems: 'flex-start', marginLeft: -E.s2 }}><Discreto titulo={todos ? 'Desmarcar todos' : 'Marcar todos'} rotulo={`${todos ? 'Desmarcar' : 'Marcar'} todos os motoristas`} onPress={() => setFora(todos ? aPagar.map((l) => l.id) : [])} /></View>
            {aPagar.map((l) => (
              <Marca key={l.id} on={!fora.includes(l.id)} rotulo={`${l.nome}, ${brl(l.ger)}`} onPress={() => setFora((L) => (L.includes(l.id) ? L.filter((x) => x !== l.id) : [...L, l.id]))}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: E.s2 }}><T v="b" style={{ flexShrink: 1 }}>{l.nome}</T><T>{brl(l.ger)}</T></View>
              </Marca>
            ))}
            <T v="b">{plural(sel.length, 'selecionado', 'selecionados')} · {brl(soma(sel))}</T>
            {erro ? <View accessibilityLiveRegion="polite"><T cor={C.errText}>{erro}</T></View> : null}
            <Botao titulo={`Marcar ${sel.length} como ${sel.length === 1 ? 'pago' : 'pagos'}`} off={!sel.length} onPress={pagar} />
            <Botao tipo="sec" titulo="Cancelar" onPress={() => abrir('pagar')} />
          </View>
        ) : null}
      </Passo>

      <Passo n={3} titulo="Enviar os PDFs" feito={nEnv === linhas.length}>
        <T v="mut">{nEnv} de {linhas.length} enviados</T>
        <Botao tipo="sec" titulo={aberto === 'pdf' ? 'Fechar a lista' : 'Enviar PDFs'} onPress={() => abrir('pdf')} />
        {aberto === 'pdf' ? (
          <View style={{ gap: E.s2 }}>
            <T v="mut">A marca de enviado fica só neste aparelho.</T>
            {linhas.map((l) => {
              const ok = enviados.includes(l.id);
              return (
                <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: E.s2 }}>
                  <View style={{ flex: 1 }}><T v="b">{l.nome}</T>{ok ? <TI n="check" cor={C.okText}>Enviado</TI> : null}</View>
                  <Botao tipo="sec" titulo={ok ? 'Enviar de novo' : 'Enviar PDF'} rotulo={`${ok ? 'Enviar de novo' : 'Enviar'} o PDF de ${l.nome}`} onPress={() => enviar(l)} />
                </View>
              );
            })}
          </View>
        ) : null}
      </Passo>

      {comMes ? (
        <Passo n={4} titulo="Fechar o mês" feito={fechado}>
          <T v="mut">{fechado ? 'Mês fechado.' : 'Os motoristas deixam de editar os dias do mês.'}</T>
          {fechado ? null : (
            <Botao tipo="sec" titulo="Fechar o mês" onPress={() => pedirFechamento(app, mes, false, nMes ? `Ainda há ${nMes} a pagar.\n` : '')} />
          )}
        </Passo>
      ) : null}
    </Card>
  );
}
