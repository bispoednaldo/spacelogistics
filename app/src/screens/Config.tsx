// Configurações do gestor: menu por frequência de uso; cada seção (as mesmas da web) abre em sua própria tela
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { avisar, confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Menu } from './Mais';
import { Abas, Botao, Campo, Card, Linha, Lista, Seletor, T, s } from '../ui';
import { brl, dataBR, dbr, deBR, mascaraData, nomeMes, somaMes } from '../format';
import { api, errMsg } from '../api';
import { compartilharTexto } from '../arquivos';
import { C } from '../theme';

const SECOES = { fech: ['Fechamento', Fechamento], hist: ['Histórico', Historico], usu: ['Cadastro de usuários', Usuarios], emp: ['Cadastro de empresas', Empresas], bkp: ['Backup', Backup] } as const;

// sem id mostra o menu; com id, a seção (voltar do cabeçalho e do aparelho retornam ao menu)
export default function Config({ id }: { id?: string }) {
  const app = useApp();
  if (id && id in SECOES) {
    const [titulo, Secao] = SECOES[id as keyof typeof SECOES];
    return (
      <>
        <T v="h1">{titulo}</T>
        <Secao />
      </>
    );
  }
  const pedidos = app.boot!.pedidos.filter((p) => p.status === 'aberto').length;
  return (
    <>
      <T v="h1">Configurações</T>
      <Menu grupos={[
        ['Rotina', [
          { icone: 'cadeado', titulo: 'Fechamento', sub: pedidos ? (pedidos === 1 ? '1 pedido de liberação aguardando' : `${pedidos} pedidos de liberação aguardando`) : 'Fechar o mês e liberar edição', rota: { tela: 'config', id: 'fech' }, aviso: pedidos },
          { icone: 'relogio', titulo: 'Histórico', sub: 'Quem alterou o quê e quando', rota: { tela: 'config', id: 'hist' } },
        ]],
        ['Cadastros', [
          { icone: 'pessoas', titulo: 'Cadastro de usuários', sub: 'Acessos, veículos e empresas liberadas', rota: { tela: 'config', id: 'usu' } },
          { icone: 'empresas', titulo: 'Cadastro de empresas', sub: 'Datas de pagamento, valores, metas e bônus', rota: { tela: 'config', id: 'emp' } },
        ]],
        ['Segurança dos dados', [
          { icone: 'nuvem', titulo: 'Backup', sub: 'Exportar e importar os registros', rota: { tela: 'config', id: 'bkp' } },
        ]],
      ]} />
    </>
  );
}

function Empresas() {
  const app = useApp(), nav = useNav();
  return (
    <>
      <T v="mut">Cadastre as empresas para as quais há rotas. Para uma empresa aparecer nas rotas, libere-a a um motorista em Configurações › Cadastro de usuários.</T>
      {app.empresas.map((e) => {
        const mots = app.boot!.usuarios.filter((u) => u.motorista && u.emps.includes(e.id)).map((u) => u.nome);
        return (
          <Card key={e.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T v="b" style={{ flex: 1 }}>{e.nome}</T>
              <Botao tipo="sec" titulo="Editar" onPress={() => nav.ir({ tela: 'empresa', id: e.id })} />
            </View>
            <T v="mut">{[e.un ? `${brl(e.un)}/pacote` : '', e.fx ? `${brl(e.fx)} fixo/rota` : '', e.regras.some((r) => r.val) ? 'Bonificações: ' + e.regras.filter((r) => r.val).map((r, n) => r.nome || `Bonificação ${n + 1}`).join(', ') : '', e.metaGanho ? `meta ${brl(e.metaGanho)}` : '', e.pg1 || e.pg2 ? 'Pagamento: ' + [e.pg1 ? `1ª quinzena no dia ${e.pg1}` : '', e.pg2 ? `2ª no dia ${e.pg2}` : ''].filter(Boolean).join(', ') : ''].filter(Boolean).join(' · ') || 'Ainda sem valores, metas ou bônus.'}</T>
            <T v="mut">{mots.length ? 'Motoristas: ' + mots.join(', ') : 'Nenhum motorista associado. Associe em Configurações › Cadastro de usuários.'}</T>
          </Card>
        );
      })}
      <Botao tipo="sec" icone="mais_um" titulo="Adicionar empresa" onPress={() => nav.ir({ tela: 'empresa' })} />
    </>
  );
}

function Usuarios() {
  const app = useApp(), nav = useNav();
  return (
    <>
      <Card>
        <Lista>
          {app.boot!.usuarios.map((u) => <Linha key={u.id} titulo={u.nome} direita="›" onPress={() => nav.ir({ tela: 'usuario', id: u.id })}
            sub={`${u.email} · ${[u.gestor && 'gestor', u.motorista && 'motorista'].filter(Boolean).join(' e ')}${u.ativo ? '' : ' · desativado'}`} />)}
        </Lista>
      </Card>
      <Botao tipo="sec" icone="mais_um" titulo="Novo usuário" onPress={() => nav.ir({ tela: 'usuario' })} />
    </>
  );
}

// fecha ou reabre o mês, depois de confirmar. `antes`: frase mostrada no começo da confirmação
export async function pedirFechamento(app: ReturnType<typeof useApp>, mes: string, fechado: boolean, antes = '') {
  await app.garantirMes(mes);
  const L = app.registros.filter((r) => r.data.startsWith(mes));
  const semReg = app.boot!.usuarios.filter((u) => u.motorista && u.ativo && !L.some((r) => r.mot === u.id)).map((u) => u.nome);
  confirmar(fechado ? 'Reabrir mês' : 'Fechar mês',
    antes + (fechado || !L.length ? nomeMes(mes) : `${nomeMes(mes)}: ${L.length} registros, ${L.reduce((a, r) => a + r.dia.fal, 0)} insucessos.${semReg.length ? ' Sem registro: ' + semReg.join(', ') + '.' : ''}`),
    () => app.acao('PUT', `/fechamento/${mes}`, { fechado: !fechado }));
}
function Fechamento() {
  const app = useApp(), hoje = app.hoje();
  const [mot, setMot] = useState('*');
  const [escopo, setEscopo] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [data, setData] = useState(dataBR(app.ontem()));
  const F = app.boot!.fechamento, abertos = app.boot!.pedidos.filter((p) => p.status === 'aberto');
  const meses = [...new Set([hoje.slice(0, 7), somaMes(hoje.slice(0, 7), -1), somaMes(hoje.slice(0, 7), -2), ...app.boot!.meses, ...F.fechados])].sort().reverse();
  const fechar = (mes: string, fechado: boolean) => pedirFechamento(app, mes, fechado);
  return (
    <>
      <T v="mut">Com o mês fechado, os motoristas não incluem, editam nem excluem dias dele. Para corrigir um dia, libere a edição.</T>
      <Card>
        <T v="b">Pedidos de liberação</T>
        {abertos.map((p) => (
          <View key={p.id} style={{ gap: 8 }}>
            <T v="b">{app.nome(p.mot)} · {dbr(p.data)}</T><T v="mut">{p.motivo}</T>
            <View style={s.row}>
              <Botao titulo="Liberar" rotulo={`Liberar edição de ${app.nome(p.mot)} em ${dbr(p.data)}`} onPress={() => app.acao('POST', `/pedidos/${p.id}`, { acao: 'liberar' })} />
              <Botao tipo="perigo" titulo="Recusar" rotulo={`Recusar o pedido de ${app.nome(p.mot)} em ${dbr(p.data)}`} onPress={() => app.acao('POST', `/pedidos/${p.id}`, { acao: 'recusar' })} />
            </View>
          </View>
        ))}
        {!abertos.length ? <T v="mut">Nenhum pedido aguardando.</T> : null}
      </Card>
      <Card>
        <T v="b">Meses</T>
        <Lista>
          {meses.map((m) => {
            const f = F.fechados.includes(m);
            return <Linha key={m} titulo={nomeMes(m)} sub={f ? 'Fechado para os motoristas' : 'Aberto'} direita={f ? 'Reabrir' : 'Fechar'} corDireita={C.act} onPress={() => fechar(m, f)} />;
          })}
        </Lista>
      </Card>
      <Card>
        <T v="b">Liberar edição (vale 7 dias)</T>
        <Seletor rotulo="Motorista" opcoes={[['*', 'Todos'], ...app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome] as [string, string])]} valor={mot} onChange={setMot} />
        <Abas opcoes={[['dia', 'Um dia'], ['semana', 'Uma semana'], ['mes', 'Um mês']]} valor={escopo} onChange={setEscopo} />
        <Campo rotulo="Data" value={data} onChangeText={(t) => setData(mascaraData(t))} keyboardType="number-pad" />
        <Botao titulo="Liberar edição" off={!deBR(data)} onPress={() => app.acao('POST', '/liberacoes', { mot, escopo, data: deBR(data) })} />
      </Card>
      <Card>
        <T v="b">Liberações ativas</T>
        <Lista>
          {F.liberacoes.map((l) => <Linha key={l.id} titulo={l.mot === '*' ? 'Todos' : app.nome(l.mot)} sub={l.ini === l.fim ? dbr(l.ini) : `${dbr(l.ini)} a ${dbr(l.fim)}`}
            direita="Revogar" corDireita={C.errText} onPress={() => confirmar('Revogar liberação', 'O período volta a ficar bloqueado.', () => app.acao('DELETE', `/liberacoes/${l.id}`))} />)}
        </Lista>
        {!F.liberacoes.length ? <T v="mut">Nenhuma liberação ativa.</T> : null}
      </Card>
    </>
  );
}

function Historico() {
  const app = useApp();
  const [itens, setItens] = useState<any[]>([]);
  const [mais, setMais] = useState(false);
  const [mot, setMot] = useState('');
  const [msg, setMsg] = useState('Carregando…');
  const ler = async (antes?: number) => {
    try {
      const r = await api('GET', `/auditoria?limite=30${mot ? '&mot=' + encodeURIComponent(mot) : ''}${antes ? '&antes=' + antes : ''}`);
      setItens((x) => (antes ? [...x, ...r.itens] : r.itens)); setMais(r.mais); setMsg(r.itens.length || antes ? '' : 'Nenhuma alteração registrada ainda.');
    } catch (e) { setMsg(errMsg(e)); }
  };
  useEffect(() => { ler(); }, [mot]);
  const quando = (t: string) => { const d = new Date(Date.parse(t.replace(' ', 'T') + 'Z') - 3 * 3600e3).toISOString(); return `${dbr(d)} ${d.slice(11, 16)}`; };
  return (
    <>
      <T v="mut">Quem alterou o quê e quando.</T>
      <Seletor rotulo="Filtrar por motorista" opcoes={[['', 'Todos os motoristas'], ...app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome] as [string, string])]} valor={mot} onChange={setMot} />
      <Card>
        <Lista>{itens.map((i) => <Linha key={i.id} titulo={i.resumo || i.acao} sub={`por ${i.por_nome || '—'} · ${quando(i.em)}`} />)}</Lista>
        {msg ? <T v="mut">{msg}</T> : null}
      </Card>
      {mais ? <Botao tipo="sec" titulo="Ver mais" onPress={() => ler(itens[itens.length - 1].id)} /> : null}
    </>
  );
}

function Backup() {
  const app = useApp();
  const [mot, setMot] = useState('');
  const baixar = async (copiar: boolean) => {
    try {
      const b = JSON.stringify(await api('GET', '/backup'));
      if (copiar) { await Clipboard.setStringAsync(b); avisar('Backup copiado', 'Cole em um lugar seguro.'); }
      else await compartilharTexto(`backup-spacelogistics-${app.hoje()}.json`, b, 'application/json');
    } catch (e) { avisar('Backup não gerado', errMsg(e)); }
  };
  const importar = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    let o: any;
    try { const a = r.assets[0]; o = JSON.parse(a.file ? await a.file.text() : await new File(a.uri).text()); } catch { return avisar('Backup inválido'); }
    let corpo: any;
    if (o?.v === 3) corpo = o;
    else if (o?.e && typeof o.e === 'object') {
      if (!mot) return avisar('Escolha o motorista', 'Este é um backup da versão antiga: escolha abaixo quem receberá os registros e importe de novo.');
      corpo = { modo: 'v2', motorista: mot, e: o.e, m: o.m };
    } else return avisar('Backup inválido');
    confirmar('Importar o backup?', 'Dias com a mesma data e motorista serão substituídos.', async () => {
      const x = await app.acao('POST', '/backup', corpo);
      if (x) avisar('Backup importado', `${x.dias || 0} dia(s) importado(s).${x.ignorados ? ` ${x.ignorados} ignorado(s).` : ''}`);
    });
  };
  return (
    <>
      <Card>
        <T v="b">Exportar</T>
        <T v="mut">O backup guarda todos os registros, empresas, usuários, regras e metas.</T>
        <Botao titulo="Baixar backup (.json)" onPress={() => baixar(false)} />
        <Botao tipo="sec" titulo="Copiar backup" onPress={() => baixar(true)} />
      </Card>
      <Card>
        <T v="b">Importar</T>
        <T v="mut">Se uma data já existir para o mesmo motorista, ela é substituída. Usuários e empresas já precisam existir.</T>
        <Seletor rotulo="Só para backup antigo: motorista que receberá os registros" opcoes={[['', 'Escolha'], ...app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome] as [string, string])]} valor={mot} onChange={setMot} />
        <Botao tipo="sec" titulo="Escolher arquivo e importar" onPress={importar} />
      </Card>
    </>
  );
}
