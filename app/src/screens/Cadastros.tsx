import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { avisar, confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { api, errMsg } from '../api';
import { Botao, Campo, Card, Chips, Par, T, s } from '../ui';
import { brl, dataBR, deBR, mascaraData, num, parseBR } from '../format';
import type { Empresa, Regra } from '../types';

const txt = (v?: number) => (v ? String(v).replace('.', ',') : '');

type Rg = { nome: string; dia: string; min: string; tipo: Regra['tipo']; val: string; modo: Regra['modo']; ini: string; fim: string };
export function EditarEmpresa({ id }: { id?: string }) {
  const app = useApp(), nav = useNav();
  const e = app.empresas.find((x) => x.id === id);
  const [nome, setNome] = useState(e?.nome || '');
  const [un, setUn] = useState(txt(e?.un));
  const [fx, setFx] = useState(txt(e?.fx));
  const [mg, setMg] = useState(txt(e?.metaGanho));
  const [ms, setMs] = useState(txt(e?.metaSuc));
  const [regras, setRegras] = useState<Rg[]>(() => (e?.regras || []).map((r) => ({
    nome: r.nome, dia: String(r.dia), min: String(r.min), tipo: r.tipo, val: txt(r.val), modo: r.modo, ini: r.ini ? dataBR(r.ini) : '', fim: r.fim ? dataBR(r.fim) : '',
  })));
  const muda = (i: number, p: Partial<Rg>) => setRegras((L) => L.map((r, j) => (j === i ? { ...r, ...p } : r)));

  // o servidor grava a lista inteira de empresas: mantemos as demais como estão
  const gravar = async (lista: Empresa[]) => { if (await app.acao('PUT', '/config', { empresas: lista })) nav.voltar(); };
  const salvar = () => {
    if (!nome.trim()) return avisar('Informe o nome da empresa');
    if (regras.some((r) => (r.ini || r.fim) && !(deBR(r.ini) && deBR(r.fim) && deBR(r.fim)! >= deBR(r.ini)!))) return avisar('Período inválido', 'Preencha início e fim do bônus, ou deixe os dois em branco.');
    const nova: Empresa = {
      id: e?.id || 'e' + Date.now().toString(36), nome: nome.trim(), un: parseBR(un), fx: parseBR(fx), metaGanho: parseBR(mg), metaSuc: parseBR(ms),
      regras: regras.map((r) => ({ nome: r.nome, dia: +r.dia, min: parseBR(r.min), tipo: r.tipo, val: parseBR(r.val), modo: r.modo,
        ...(r.ini ? { ini: deBR(r.ini)!, fim: deBR(r.fim)! } : {}) })),
    };
    gravar(e ? app.empresas.map((x) => (x.id === e.id ? nova : x)) : [...app.empresas, nova]);
  };
  return (
    <>
      <T v="h1">{e ? e.nome : 'Nova empresa'}</T>
      <Card>
        <Campo rotulo="Nome" value={nome} onChangeText={setNome} maxLength={40} />
        <Par>
          <Campo rotulo="R$ por pacote" value={un} onChangeText={setUn} keyboardType="decimal-pad" />
          <Campo rotulo="Fixo por rota (R$)" value={fx} onChangeText={setFx} keyboardType="decimal-pad" />
        </Par>
        <Par>
          <Campo rotulo="Meta de ganhos (R$)" value={mg} onChangeText={setMg} keyboardType="decimal-pad" />
          <Campo rotulo="Meta de sucesso (%)" value={ms} onChangeText={setMs} keyboardType="decimal-pad" />
        </Par>
      </Card>
      {regras.map((r, i) => (
        <Card key={i}>
          <T v="h2">Bônus {i + 1}</T>
          <Campo rotulo="Nome" value={r.nome} onChangeText={(v) => muda(i, { nome: v })} />
          <Chips opcoes={[['-1', 'Todo dia'], ['0', 'dom'], ['1', 'seg'], ['2', 'ter'], ['3', 'qua'], ['4', 'qui'], ['5', 'sex'], ['6', 'sáb']]} valor={r.dia} onChange={(v) => muda(i, { dia: v })} />
          <Chips opcoes={[['fixo', 'Valor fixo'], ['todos', 'Por pacote (todos)'], ['pkg', 'Por pacote (a partir da faixa)']]} valor={r.tipo} onChange={(v) => muda(i, { tipo: v })} />
          <Par>
            <Campo rotulo="A partir de (pacotes)" value={r.min} onChangeText={(v) => muda(i, { min: v.replace(/\D/g, '') })} keyboardType="number-pad" />
            <Campo rotulo="Valor (R$)" value={r.val} onChangeText={(v) => muda(i, { val: v })} keyboardType="decimal-pad" />
          </Par>
          <Chips opcoes={[['acum', 'Acumula'], ['cond', 'Só a maior faixa']]} valor={r.modo} onChange={(v) => muda(i, { modo: v })} />
          <Par>
            <Campo rotulo="Vale de (opcional)" value={r.ini} onChangeText={(v) => muda(i, { ini: mascaraData(v) })} keyboardType="number-pad" />
            <Campo rotulo="Até" value={r.fim} onChangeText={(v) => muda(i, { fim: mascaraData(v) })} keyboardType="number-pad" />
          </Par>
          <Botao tipo="perigo" titulo="Remover bônus" onPress={() => setRegras((L) => L.filter((_, j) => j !== i))} />
        </Card>
      ))}
      <Botao tipo="sec" titulo="+ Adicionar bônus" onPress={() => setRegras((L) => [...L, { nome: '', dia: '-1', min: '0', tipo: 'fixo', val: '', modo: 'acum', ini: '', fim: '' }])} />
      <Botao titulo="Salvar empresa" onPress={salvar} />
      {e ? <Botao tipo="sec" titulo="Recalcular bônus dos dias já lançados" onPress={() => confirmar('Recalcular bônus',
        'Aplica as regras salvas a todos os dias já lançados. Meses fechados não são alterados.', async () => {
          try {
            const r = await api('POST', '/recalcular', {}); await app.carregar();
            avisar(r.alterados ? `Bônus recalculado em ${r.alterados} dia(s).` : 'Nenhum dia precisou de ajuste.',
              r.pulados ? `${r.pulados} dia(s) de meses fechados ficaram como estavam. Reabra o mês para recalculá-los.` : '');
          }
          catch (x) { avisar('Não foi possível recalcular', errMsg(x)); }
        })} /> : null}
      {e ? <T v="mut">Mudar uma regra não altera os dias passados. Salve e use o botão acima para aplicá-la a eles.</T> : null}
      {e ? <Botao tipo="perigo" titulo="Excluir empresa" onPress={() => confirmar('Excluir empresa', `${e.nome} será removida dos cadastros e dos acessos dos motoristas.`,
        () => gravar(app.empresas.filter((x) => x.id !== e.id)))} /> : null}
    </>
  );
}

const Chave = ({ l, v, set }: { l: string; v: boolean; set: (v: boolean) => void }) => (
  <View style={[s.linha, { justifyContent: 'space-between' }]}><T>{l}</T><Switch accessibilityLabel={l} value={v} onValueChange={set} /></View>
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
