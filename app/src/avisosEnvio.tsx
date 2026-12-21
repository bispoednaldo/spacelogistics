// Último aviso e envios não aceitos: sempre no topo do Início (gestor e motorista)
import React from 'react';
import { confirmar, limparUltAviso, useApp, useUltAviso } from './store';
import { useNav } from './nav';
import { Botao, Card, T } from './ui';
import { C } from './theme';
import { brl, dbr, num } from './format';

const resumo = (metodo: string, d: any) => metodo === 'DELETE' ? 'excluir o dia'
  : d ? `${num(d.ent)} entregues · ${num(+d.fal || 0)} insucessos · ${brl(+d.gan || 0)}` : 'sem registro';

export function AvisosEnvio() {
  const app = useApp(), nav = useNav(), ult = useUltAviso(), G = app.gestor;
  return (
    <>
      {ult && !app.recus.length ? (
        <Card accessibilityRole="alert" style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="h2">{ult.titulo} · {new Date(ult.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</T>
          {ult.texto ? <T>{ult.texto}</T> : null}
          <Botao tipo="sec" titulo="Fechar" onPress={limparUltAviso} />
        </Card>
      ) : null}
      {app.recus.map((r) => (
        <Card key={r.id} style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="h2">Envio não aceito{r.data ? ` · ${dbr(r.data)}` : ''}{G && r.mot ? ` · ${app.nome(r.mot)}` : ''}</T>
          <T>{r.msg}</T>
          {r.erro ? <T v="mut">Motivo: {r.erro}</T> : null}
          <T v="mut">Seu: {resumo(r.method, r.body)}</T>
          {r.erro === 'conflito' ? <T v="mut">No servidor: {resumo('PUT', r.servidor)}</T> : null}
          {(r.erro === 'mes_fechado' || r.erro === 'retroativo') && r.data ? <Botao tipo="sec" titulo="Pedir liberação" onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} /> : null}
          <Botao titulo={r.erro === 'conflito' ? 'Usar o meu' : 'Tentar de novo'} onPress={() => app.resolver(r.id, true)} />
          <Botao tipo="sec" titulo={r.erro === 'conflito' ? 'Manter o do servidor' : 'Descartar'}
            onPress={() => confirmar('Descartar o seu envio?', 'O que você digitou será apagado deste aparelho.', () => app.resolver(r.id, false))} />
        </Card>
      ))}
    </>
  );
}
