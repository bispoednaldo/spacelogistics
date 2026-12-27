// Fechamento guiado: conferir, pagar, enviar os PDFs e fechar o mês. Fica no topo do Fechamento da quinzena
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Card, Icone, T, TI } from '../ui';
import { C, E, F } from '../theme';
import { brl, dbr } from '../format';
import { plural } from '../stats';
import { pedirFechamento } from './Config';

type Linha = { id: string; nome: string; ger: number; pago: boolean; falta: number };
type P = { mes: string; q: 1 | 2; ini: string; fim: string; linhas: Linha[]; pdf: (id: string, ger: number) => Promise<boolean> };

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

export default function PassosFechamento({ mes, q, ini, fim, linhas, pdf }: P) {
  const app = useApp(), nav = useNav(), hoje = app.hoje();
  const [aberto, setAberto] = useState<'' | 'pdf'>('');
  const chave = `pdfs_${app.eu.id}_${mes}_${q}`;
  const [enviados, setEnviados] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(chave).then((t) => { const L = JSON.parse(t || '[]'); if (Array.isArray(L)) setEnviados(L.map(String)); }).catch(() => { /* sem a marca, só mostra "Enviar PDF" */ }); }, [chave]);

  const dentro = (k: string) => k >= ini && k <= fim, G = app.pendencias;
  const nConf = G.pedidos.filter((p) => dentro(p.data)).length + G.conferir.filter((c) => dentro(c.data)).length;
  const aPagar = linhas.filter((l) => !l.pago);
  const nEnv = linhas.filter((l) => enviados.includes(l.id)).length;
  const correndo = fim >= hoje, aviso = `Esta quinzena termina em ${dbr(fim)}. Os valores ainda podem mudar.`;
  const comMes = q === 2 && fim < hoje, nMes = app.pagLista.filter((p) => !p.aberto && !p.pago && p.fim.slice(0, 7) === mes).length, fechado = app.boot!.fechamento.fechados.includes(mes);

  const enviar = async (l: Linha) => {
    if (!(await pdf(l.id, l.ger))) return;
    setEnviados((L) => {
      const n = [...new Set([...L, l.id])];
      AsyncStorage.setItem(chave, JSON.stringify(n)).catch(() => { /* a marca é só um lembrete */ });
      return n;
    });
  };
  const abrir = () => setAberto((a) => (a ? '' : 'pdf'));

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
        <T v="mut">{aPagar.length ? `${linhas.length - aPagar.length} de ${linhas.length} pagos · faltam ${brl(aPagar.reduce((a, l) => a + l.falta, 0))}` : 'Todos pagos.'}</T>
        {aPagar.length ? <Botao tipo="sec" titulo="Ver pagamentos" onPress={() => nav.ir({ tela: 'pagamentos' })} /> : null}
      </Passo>

      <Passo n={3} titulo="Enviar os PDFs" feito={nEnv === linhas.length}>
        <T v="mut">{nEnv} de {linhas.length} enviados</T>
        <Botao tipo="sec" titulo={aberto === 'pdf' ? 'Fechar a lista' : 'Enviar PDFs'} onPress={abrir} />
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
