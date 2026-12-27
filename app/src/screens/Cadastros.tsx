import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { avisar, confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { C } from '../theme';
import CALC from '../calc';
import { api, errMsg } from '../api';
import { Abas, Botao, Campo, Card, Chips, Par, T, s } from '../ui';
import { brl, dataBR, deBR, mascaraData, num, parseBR } from '../format';
import type { Empresa, Regra } from '../types';

const txt = (v?: number) => (v ? String(v).replace('.', ',') : '');

type Rg = { nome: string; dia: string; min: string; tipo: Regra['tipo']; val: string; modo: Regra['modo']; ini: string; fim: string; tem: boolean };
export function EditarEmpresa({ id }: { id?: string }) {
  const app = useApp(), nav = useNav();
  const e = app.empresas.find((x) => x.id === id);
  const [nome, setNome] = useState(e?.nome || '');
  const [un, setUn] = useState(txt(e?.un));
  const [fx, setFx] = useState(txt(e?.fx));
  const [mg, setMg] = useState(txt(e?.metaGanho));
  const [ms, setMs] = useState(txt(e?.metaSuc));
  const [pg1, setPg1] = useState(e?.pg1 ? String(e.pg1) : ''), [pg2, setPg2] = useState(e?.pg2 ? String(e.pg2) : ''); // dia do pagamento de cada quinzena
  const pgRuim = (v: string) => v !== '' && !(+v >= 1 && +v <= 31);
  const [regras, setRegras] = useState<Rg[]>(() => (e?.regras || []).map((r) => ({
    nome: r.nome, dia: String(r.dia), min: String(r.min), tipo: r.tipo, val: txt(r.val), modo: r.modo, ini: r.ini ? dataBR(r.ini) : '', fim: r.fim ? dataBR(r.fim) : '', tem: !!(r.ini || r.fim),
  })));
  const [aba, setAba] = useState<'met' | 'bon' | 'val'>('met');
  const [vt, setVt] = useState<'pct' | 'fix'>('pct');
  const mots = app.boot!.usuarios.filter((u) => u.motorista && e && u.emps.includes(e.id)).map((u) => u.nome);
  const muda = (i: number, p: Partial<Rg>) => setRegras((L) => L.map((r, j) => (j === i ? { ...r, ...p } : r)));

  // o servidor grava a lista inteira de empresas: mantemos as demais como estão
  // com a versão lida ao abrir a tela: se outro gestor mudou algo nesse meio-tempo, o servidor recusa em vez de apagar a mudança dele
  const [cv] = useState(app.boot!.cv), [base] = useState(app.empresas);
  const gravar = async (lista: Empresa[]) => { if (await app.acao('PUT', '/config', { empresas: lista }, cv != null ? { 'if-match': `"${cv}"` } : undefined)) nav.voltar(); };
  const salvar = () => {
    if (!nome.trim()) return avisar('Informe o nome da empresa');
    if (pgRuim(pg1) || pgRuim(pg2)) return avisar('Dia de pagamento inválido', 'Informe um dia de 1 a 31, ou deixe em branco.');
    if (regras.some((r) => r.tem && !(deBR(r.ini) && deBR(r.fim) && deBR(r.fim)! >= deBR(r.ini)!))) return avisar('Período inválido', 'Preencha início e fim do bônus, ou deixe os dois em branco.');
    const nova: Empresa = {
      id: e?.id || 'e' + Date.now().toString(36), nome: nome.trim(), un: parseBR(un), fx: parseBR(fx), metaGanho: parseBR(mg), metaSuc: parseBR(ms), pg1: +pg1 || 0, pg2: +pg2 || 0,
      regras: regras.map((r, n) => ({ nome: r.nome.trim().slice(0, 40) || `Bonificação ${n + 1}`, dia: +r.dia, min: parseBR(r.min), tipo: r.tipo, val: parseBR(r.val), modo: r.modo,
        ...(r.tem && r.ini ? { ini: deBR(r.ini)!, fim: deBR(r.fim)! } : {}) })),
    };
    gravar(e ? base.map((x) => (x.id === e.id ? nova : x)) : [...base, nova]);
  };
  return (
    <>
      <T v="h1">{e ? e.nome : 'Nova empresa'}</T>
      <Card>
        <Campo rotulo="Nome da empresa" value={nome} onChangeText={setNome} maxLength={40} placeholder="Ex.: Empresa A" />
        {mots.length ? <T v="mut">Motoristas: {mots.join(', ')}</T> : <T v="mut" cor={C.errText}>Nenhum motorista associado. Associe em Configurações › Cadastro de usuários.</T>}
      </Card>
      <Card>
        <T v="b">Datas de pagamento</T>
        <T v="mut">Em que dia do mês esta empresa paga cada quinzena.</T>
        <Par style={{ alignItems: 'flex-start' }}>
          <Campo rotulo="1ª quinzena (1 a 15)" value={pg1} onChangeText={(t) => setPg1(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="Dia. Ex.: 5" erro={pgRuim(pg1) && 'De 1 a 31'} />
          <Campo rotulo="2ª quinzena (16 ao fim)" value={pg2} onChangeText={(t) => setPg2(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="Dia. Ex.: 20" erro={pgRuim(pg2) && 'De 1 a 31'} />
        </Par>
        <T v="mut">{pgRuim(pg1) || pgRuim(pg2) ? 'Informe um dia de 1 a 31.' : CALC.exemploPagamento(+pg1, +pg2, app.hoje()) || 'Sem data, a quinzena aparece só como "a pagar".'}</T>
      </Card>
      <Abas opcoes={[['met', 'Metas'], ['bon', 'Bonificação'], ['val', 'Valores']]} valor={aba} onChange={setAba} />
      {aba === 'met' ? (
        <Card>
          <T v="mut">Meta da empresa no mês. O ganho considerado é o bruto: pacotes, valor fixo e bônus.</T>
          <Campo rotulo="Meta de ganhos / mês (R$, bruto)" value={mg} onChangeText={setMg} keyboardType="decimal-pad" placeholder="0,00" />
          <Campo rotulo="Meta de taxa de sucesso (%)" value={ms} onChangeText={setMs} keyboardType="decimal-pad" placeholder="98,00" />
        </Card>
      ) : null}
      {aba === 'val' ? (
        <Card>
          <Abas opcoes={[['pct', 'Valor por pacote'], ['fix', 'Valor fixo']]} valor={vt} onChange={setVt} />
          {vt === 'pct' ? <>
            <T v="mut">Quanto a empresa paga por pacote entregue. É o valor sugerido ao escolher a empresa numa rota, e você ainda pode alterá-lo na rota.</T>
            <Campo rotulo="Valor por pacote (R$)" value={un} onChangeText={setUn} keyboardType="decimal-pad" placeholder="0,00" />
          </> : <>
            <T v="mut">Quantia fixa que a empresa paga por rota realizada, somada ao ganho por pacote. Deixe em zero se não houver. O campo só aparece na rota quando alguma empresa tiver valor fixo.</T>
            <Campo rotulo="Valor fixo por rota (R$)" value={fx} onChangeText={setFx} keyboardType="decimal-pad" placeholder="0,00" />
          </>}
        </Card>
      ) : null}
      {aba === 'bon' ? <>
        <T v="mut">Regras de bônus da empresa. Em cada dia, o bônus é calculado sobre os pacotes de cada motorista nessa empresa. Cada regra é acumulativa (soma com as outras) ou condicional (por faixas: vale só a de maior mínimo atingida).</T>
        <T v="mut">"Valor fixo" paga uma vez. "Em todos os pacotes": ao atingir o mínimo, cada pacote do dia recebe o adicional. "Só nos pacotes acima do mínimo": paga apenas do pacote de número mínimo em diante.</T>
        {regras.map((r, i) => (
          <Card key={i}>
            <Campo rotulo="Nome da bonificação / campanha" value={r.nome} onChangeText={(v) => muda(i, { nome: v })} maxLength={40} placeholder="Ex.: Campanha de Natal" />
            <T v="mut">Dia</T>
            <Chips opcoes={[['-1', 'Todos os dias'], ['0', 'dom'], ['1', 'seg'], ['2', 'ter'], ['3', 'qua'], ['4', 'qui'], ['5', 'sex'], ['6', 'sáb']]} valor={r.dia} onChange={(v) => muda(i, { dia: v })} />
            <T v="mut">Tipo</T>
            <Chips opcoes={[['fixo', 'Valor fixo (R$)'], ['todos', 'R$ em todos os pacotes'], ['pkg', 'R$ só nos pacotes acima do mínimo']]} valor={r.tipo} onChange={(v) => muda(i, { tipo: v })} />
            <Par>
              <Campo rotulo="A partir de (pacotes)" value={r.min} onChangeText={(v) => muda(i, { min: v.replace(/\D/g, '') })} keyboardType="number-pad" placeholder="70" />
              <Campo rotulo="Valor (R$)" value={r.val} onChangeText={(v) => muda(i, { val: v })} keyboardType="decimal-pad" placeholder="0,00" />
            </Par>
            <T v="mut">Tipo de bonificação</T>
            <Chips opcoes={[['acum', 'Acumulativa: soma com as outras'], ['cond', 'Condicional: vale a de maior faixa atingida']]} valor={r.modo} onChange={(v) => muda(i, { modo: v })} />
            <T v="mut">Validade</T>
            <Chips opcoes={[['nao', 'Sem validade: recorrente e automática'], ['sim', 'Com período (início e fim)']]} valor={r.tem ? 'sim' : 'nao'} onChange={(v) => muda(i, v === 'sim' ? { tem: true } : { tem: false, ini: '', fim: '' })} />
            {r.tem ? (
              <Par>
                <Campo rotulo="Início" value={r.ini} onChangeText={(v) => muda(i, { ini: mascaraData(v) })} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
                <Campo rotulo="Fim" value={r.fim} onChangeText={(v) => muda(i, { fim: mascaraData(v) })} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
              </Par>
            ) : null}
            <Botao tipo="perigo" titulo="Remover regra" onPress={() => setRegras((L) => L.filter((_, j) => j !== i))} />
          </Card>
        ))}
        {!regras.length ? <T v="mut">Nenhuma regra de bônus.</T> : null}
        <Botao tipo="sec" icone="mais_um" titulo="Adicionar regra" onPress={() => setRegras((L) => [...L, { nome: '', dia: '-1', min: '0', tipo: 'fixo', val: '', modo: 'acum', ini: '', fim: '', tem: false }])} />
      </> : null}
      <Botao titulo="Salvar" onPress={salvar} />
      {e && aba === 'bon' ? <Botao tipo="sec" titulo="Recalcular bônus dos dias já lançados" onPress={() => confirmar('Recalcular bônus',
        'Aplica as regras salvas aos dias já lançados. Meses fechados não mudam.', async () => {
          try { const r = await api('POST', '/recalcular'); await app.carregar(); avisar(r.alterados ? `Bônus recalculado em ${r.alterados} dia(s).` : 'Nenhum dia precisou de ajuste.', r.preservados ? `${r.preservados} dia(s) de mês fechado não mudaram.` : ''); }
          catch (x) { avisar('Não foi possível recalcular', errMsg(x)); }
        })} /> : null}
      {e && aba === 'bon' ? <T v="mut">Mudar uma regra não altera os dias passados. Use o botão acima para aplicar a regra nova a eles.</T> : null}
      {e ? <Botao tipo="perigo" titulo="Remover empresa" onPress={() => confirmar('Excluir empresa', `${e.nome} será removida dos cadastros e dos acessos dos motoristas.`,
        () => gravar(base.filter((x) => x.id !== e.id)))} /> : null}
    </>
  );
}

const Chave = ({ l, v, set }: { l: string; v: boolean; set: (v: boolean) => void }) => (
  <View style={[s.linha, { justifyContent: 'space-between' }]}><T>{l}</T><Switch accessibilityLabel={l} trackColor={{ false: C.ctl, true: C.btn }} thumbColor={C.white} value={v} onValueChange={set} /></View>
);
export function EditarUsuario({ id }: { id?: string }) {
  const app = useApp(), nav = useNav();
  const u = app.boot!.usuarios.find((x) => x.id === id);
  const [f, set] = useState({ email: u?.email || '', nome: u?.nome || '', gestor: u?.gestor ?? false, motorista: u?.motorista ?? true, veic: u?.veic || '', placa: u?.placa || '', emps: u?.emps || [], ativo: u?.ativo ?? true });
  return (
    <>
      <T v="h1">{u ? u.nome : 'Novo usuário'}</T>
      <Card>
        <Campo rotulo="E-mail" value={f.email} onChangeText={(email) => set({ ...f, email })} autoCapitalize="none" keyboardType="email-address" />
        <Campo rotulo="Nome" value={f.nome} onChangeText={(nome) => set({ ...f, nome })} />
        <Chave l="Gestor" v={f.gestor} set={(gestor) => set({ ...f, gestor })} />
        <Chave l="Motorista" v={f.motorista} set={(motorista) => set({ ...f, motorista })} />
        <Chave l="Ativo" v={f.ativo} set={(ativo) => set({ ...f, ativo })} />
      </Card>
      {f.motorista ? (
        <Card>
          <Par>
            <Campo rotulo="Veículo" value={f.veic} onChangeText={(veic) => set({ ...f, veic })} />
            <Campo rotulo="Placa" value={f.placa} onChangeText={(placa) => set({ ...f, placa })} autoCapitalize="characters" />
          </Par>
          <T v="b">Empresas liberadas</T>
          {app.empresas.map((e) => <Chave key={e.id} l={e.nome} v={f.emps.includes(e.id)}
            set={(on) => set({ ...f, emps: on ? [...f.emps, e.id] : f.emps.filter((x) => x !== e.id) })} />)}
        </Card>
      ) : null}
      <Botao titulo="Salvar usuário" onPress={async () => { if (await app.acao(u ? 'PUT' : 'POST', u ? `/usuarios/${u.id}` : '/usuarios', f)) nav.voltar(); }} />
    </>
  );
}
