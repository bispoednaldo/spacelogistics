import React, { useEffect, useState } from 'react';
import { sujo } from '../lembrar';
import { Pressable, Share, Text, View } from 'react-native';
import CALC from '../calc';
import { avisar, confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Campo, Card, Chips, Icone, Par, Seletor, T, s } from '../ui';
import { C, E, F } from '../theme';
import { brl, dataBR, dbr, deBR, horaValida, mascaraData, mascaraHora, num, parseBR } from '../format';
import { api, errMsg } from '../api';

const CATS = ['Combustível', 'Alimentação', 'Manutenção', 'Pedágio / Estacionamento', 'Lavagem', 'Multa', 'Outros'];
type R = { i0?: number; nome: string; emp: string; ent: string; fal: string; par: string; km: string; ini: string; fim: string; un: string; fx: string; bex: string };
const hora = (t: string) => (t.length === 4 ? '0' + t : t);
const txt = (v?: number) => (v ? String(v).replace('.', ',') : '');

export default function Registro({ data, mot }: { data?: string; mot?: string }) {
  const app = useApp(), nav = useNav(), G = app.gestor;
  const motoristas = app.boot!.usuarios.filter((u) => u.motorista && u.ativo);
  const [quem, setQuem] = useState(mot || (G ? motoristas[0]?.id || '' : app.eu.id));
  const antigo = data ? app.registros.find((r) => r.data === data && r.mot === quem)?.dia : undefined;
  const dono = app.boot!.usuarios.find((u) => u.id === quem);
  const emps = app.empresas.filter((e) => !dono?.emps.length || dono.emps.includes(e.id));
  const nova = (): R => ({ nome: '', emp: emps[0]?.id || '', ent: '', fal: '', par: '', km: '', ini: '', fim: '', un: txt(emps[0]?.un), fx: txt(emps[0]?.fx), bex: '' });
  const [quando, setQuando] = useState(dataBR(data || app.hoje()));
  const [rotas, setRotas] = useState<R[]>(() => antigo ? antigo.rotas.map((r, i0) => ({
    i0,
    nome: r.nome, emp: r.emp, ent: String(r.ent), fal: String(r.fal), par: txt(r.par), km: txt(r.km), ini: r.ini, fim: r.fim, un: txt(r.un), fx: txt(r.fx), bex: txt(r.bex),
  })) : [nova()]);
  const [desp, setDesp] = useState(() => (antigo?.desp || []).map((d) => ({ cat: d.cat, val: txt(d.val) })));
  const [calc, setCalc] = useState(false);
  const [despAberta, setDespAberta] = useState(() => (antigo?.desp || []).length > 0);
  const [marcar, setMarcar] = useState(false);
  const [aberta, setAberta] = useState<number | null>(null);
  const [motivo, setMotivo] = useState('');
  const [indo, setIndo] = useState(false);
  // versão do dia no momento em que o formulário abriu
  const [vAberto] = useState(() => (data ? app.versao(quem, data) : undefined));

  // alterou algo desde que abriu? então pergunta antes de descartar
  const agora = JSON.stringify([quando, rotas, desp]);
  const [aoAbrir] = useState(agora);
  sujo.v = agora !== aoAbrir;
  useEffect(() => () => { sujo.v = false; }, []);
  const mesDigitado = deBR(quando)?.slice(0, 7);
  useEffect(() => { if (mesDigitado) app.garantirMes(mesDigitado); }, [mesDigitado]);

  if (!emps.length) return <Card><T>{G ? 'Cadastre uma empresa e um motorista antes de registrar.' : 'Nenhuma empresa liberada para você. Fale com o gestor.'}</T></Card>;
  if (!quem) return <Card><T>Cadastre um motorista antes de registrar.</T></Card>;

  const k = deBR(quando);
  const muda = (i: number, p: Partial<R>) => setRotas((L) => L.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const montar = () => {
    const E = app.empresas;
    const d = CALC.montarDia(k || app.hoje(), rotas.map((r) => ({
      i0: r.i0, nome: r.nome, emp: r.emp, mot: quem, ent: parseBR(r.ent), fal: parseBR(r.fal), par: parseBR(r.par), km: parseBR(r.km), ini: hora(r.ini), fim: hora(r.fim), un: parseBR(r.un), fx: parseBR(r.fx), bex: parseBR(r.bex),
    })), desp.map((x) => ({ cat: x.cat, val: parseBR(x.val) })), '', antigo || null,
    { E, mdef: quem, empNome: (id: string) => E.find((e) => e.id === id)?.nome || 'Empresa', motNome: () => dono?.nome || '' });
    delete d.base;
    return d;
  };
  const previa = montar();
  const travaData = k && app.travado(k, quem) ? k : data && app.travado(data, quem) ? data : null;
  const pedido = travaData ? app.boot!.pedidos.find((p) => p.data === travaData && p.mot === app.eu.id) : null;

  const salvar = async () => {
    setMarcar(true);
    if (!k) return avisar('Data inválida', 'Use o formato dia/mês/ano.');
    if (rotas.some((r) => r.ent.trim() === '' || r.fal.trim() === '' || !r.ini || !r.fim)) return avisar('Campos obrigatórios', 'Preencha entregues, insucessos, início e término.');
    if (rotas.some((r) => !horaValida(r.ini) || !horaValida(r.fim))) return avisar('Horário inválido', 'Use o formato 08:30.');
    if (k !== data && app.registros.some((r) => r.data === k && r.mot === quem)) return avisar('Já existe registro nesta data', 'Abra o dia pela lista para editar.');
    const gravar = async () => {
      setIndo(true);
      sujo.v = false;
      await app.salvarDia(quem, k, previa, previa.desp.map((x: any) => ({ cat: x.cat, val: x.val })), data, vAberto);
      sujo.v = false;
      nav.voltar();
    };
    if (k > app.hoje()) return avisar('Data no futuro', `${dbr(k)} ainda não chegou.`);
    if (previa.hr > 24) return avisar('Horários impossíveis', 'As rotas somam mais de 24 horas. Confira início e término.');
    const longa = previa.rotas.find((r: any) => r.hr > 16);
    if (longa) return confirmar('Rota muito longa', `${longa.ini} às ${longa.fim} dá mais de 16 horas. Está certo?`, gravar);
    await gravar();
  };

  return (
    <>
      <T v="h1">{data ? 'Editar dia' : 'Registrar dia'}</T>
      {G && !data ? <Seletor rotulo="Motorista" opcoes={motoristas.map((u) => [u.id, u.nome] as [string, string])} valor={quem} onChange={(v) => {
        // mantém o que foi digitado; só troca a empresa que o novo motorista não atende
        const d = app.boot!.usuarios.find((u) => u.id === v);
        const ok = app.empresas.filter((e) => !d?.emps.length || d.emps.includes(e.id));
        setQuem(v);
        setRotas((L) => L.map((r) => ok.some((e) => e.id === r.emp) ? r : { ...r, emp: ok[0]?.id || '', un: txt(ok[0]?.un), fx: txt(ok[0]?.fx) }));
      }} /> : null}
      {true ? (
        <Par>
          <Campo rotulo="Data" value={quando} onChangeText={(t) => setQuando(mascaraData(t))} keyboardType="number-pad" erro={marcar && !k} />
          <Seletor rotulo="Empresa" opcoes={emps.map((e) => [e.id, e.nome] as [string, string])} valor={rotas[0].emp} onChange={(v) => { const e = emps.find((x) => x.id === v)!; muda(0, { emp: v, un: txt(e.un), fx: txt(e.fx) }); }} />
        </Par>
      ) : <Campo rotulo="Data" value={quando} onChangeText={(t) => setQuando(mascaraData(t))} keyboardType="number-pad" erro={marcar && !k} />}

      {travaData ? (
        <Card style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="b">O dia {dbr(travaData)} está bloqueado.</T>
          {pedido?.status === 'aberto' ? <T>Pedido enviado. Aguarde o gestor.</T> : <>
            {pedido?.status === 'recusado' ? <T cor={C.errText}>O último pedido foi recusado.</T> : null}
            <Campo rotulo="Motivo do pedido" value={motivo} onChangeText={setMotivo} />
            <Botao titulo="Pedir liberação" off={motivo.trim().length < 3} onPress={async () => {
              try { await api('POST', '/pedidos', { data: travaData, motivo: motivo.trim() }); await app.carregar(); } catch (e) { avisar('Pedido não enviado', errMsg(e)); }
            }} />
          </>}
        </Card>
      ) : null}

      {rotas.map((r, i) => (
        <Caixa key={i} unica={rotas.length === 1}>
          {rotas.length > 1 ? <T v="h2">Rota {i + 1}</T> : null}
          {i === 0 ? null : <Chips opcoes={emps.map((e) => [e.id, e.nome] as [string, string])} valor={r.emp} onChange={(v) => { const e = emps.find((x) => x.id === v)!; muda(i, { emp: v, un: txt(e.un), fx: txt(e.fx) }); }} />}
          <Par>
            <Campo rotulo="Entregues *" value={r.ent} onChangeText={(t) => muda(i, { ent: t.replace(/\D/g, '') })} keyboardType="number-pad" erro={marcar && r.ent === ''} />
            <Campo rotulo="Insucessos *" value={r.fal} onChangeText={(t) => muda(i, { fal: t.replace(/\D/g, '') })} keyboardType="number-pad" erro={marcar && r.fal === ''} />
          </Par>
          <Par>
            <Campo rotulo="Início *" value={r.ini} placeholder="08:00" onChangeText={(t) => muda(i, { ini: mascaraHora(t) })} keyboardType="number-pad" erro={marcar && (!r.ini || !horaValida(r.ini))} />
            <Campo rotulo="Término *" value={r.fim} placeholder="17:00" onChangeText={(t) => muda(i, { fim: mascaraHora(t) })} keyboardType="number-pad" erro={marcar && (!r.fim || !horaValida(r.fim))} />
            <Campo rotulo="Paradas" value={r.par} onChangeText={(t) => muda(i, { par: t.replace(/\D/g, '') })} keyboardType="number-pad" />
          </Par>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta === i }} onPress={() => setAberta(aberta === i ? null : i)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T v="b" cor={C.act}>{aberta === i ? '▾' : '▸'} Valor por pacote e detalhes da rota</T>
          </Pressable>
          {aberta === i ? <>
            <Campo rotulo="Nome da rota" value={r.nome} onChangeText={(t) => muda(i, { nome: t })} maxLength={40} />
            {true ? <>
              <Par>
                <Campo rotulo="R$ por pacote" value={r.un} onChangeText={(t) => muda(i, { un: t })} keyboardType="decimal-pad" />
                <Campo rotulo="Fixo (R$)" value={r.fx} onChangeText={(t) => muda(i, { fx: t })} keyboardType="decimal-pad" />
              </Par>
              <Campo rotulo="Bônus manual (R$)" value={r.bex} onChangeText={(t) => muda(i, { bex: t })} keyboardType="numeric" />
            </> : null}
          </> : null}
          {rotas.length > 1 ? <Botao tipo="perigo" titulo="Remover rota" onPress={() => setRotas((L) => L.filter((_, j) => j !== i))} /> : null}
        </Caixa>
      ))}
      <Botao tipo="sec" titulo="+ Adicionar rota" onPress={() => setRotas((L) => [...L, nova()])} />

      {!G && quem === app.eu.id ? (
        <View style={{ gap: E.s3 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: despAberta }} onPress={() => setDespAberta(!despAberta)}
            style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: E.s2, paddingHorizontal: E.s4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.ctl, borderRadius: 14, backgroundColor: C.card }}>
            <Icone n="cadeado" size={16} cor={C.tx} />
            <T v="b" style={{ flex: 1, fontSize: 14 }} >Despesas · só neste aparelho</T>
            <T v="b" cor={C.act}>{previa.dep ? brl(previa.dep) : '+ Adicionar'}</T>
          </Pressable>
          {despAberta ? (
            <Card>
              {desp.map((d, i) => (
                <View key={i} style={{ gap: 8 }}>
                  <Chips opcoes={CATS.map((c) => [c, c] as [string, string])} valor={d.cat} onChange={(v) => setDesp((L) => L.map((x, j) => (j === i ? { ...x, cat: v } : x)))} />
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                    <Campo rotulo="Valor (R$)" style={{ flex: 1 }} value={d.val} keyboardType="decimal-pad" onChangeText={(t) => setDesp((L) => L.map((x, j) => (j === i ? { ...x, val: t } : x)))} />
                    <Botao tipo="perigo" titulo="Remover" onPress={() => setDesp((L) => L.filter((_, j) => j !== i))} />
                  </View>
                </View>
              ))}
              <Botao tipo="sec" titulo="+ Adicionar despesa" onPress={() => setDesp((L) => [...L, { cat: CATS[0], val: '' }])} />
              <T v="mut">Ficam só neste aparelho: o gestor não as vê.</T>
            </Card>
          ) : null}
        </View>
      ) : null}

      <View style={{ backgroundColor: C.okBg, borderRadius: 14, padding: E.s4, gap: E.s1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Text style={{ fontFamily: F.t, fontSize: 14, color: C.okText }}>{G ? 'Ganho do dia' : 'Ganho estimado'}</Text>
            <Text style={{ fontFamily: F.h, fontSize: previa.gan >= 10000 ? 24 : 28, color: C.okText }}>{brl(previa.gan)}</Text>
          </View>
          {!G ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: F.t, fontSize: 14, color: C.okText }}>Líquido para você</Text>
              <Text style={{ fontFamily: F.h, fontSize: 18, color: C.okText }}>{brl(previa.gan - previa.dep)}</Text>
            </View>
          ) : null}
        </View>
        {true ? (
          <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: calc }} onPress={() => setCalc(!calc)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.tb, fontSize: 14, color: C.okText }}>{calc ? '▾' : '▸'} Ver cálculo</Text>
            </Pressable>
            {calc ? (
              <View style={{ gap: 2 }}>
                {rotas.map((r, i) => (+r.ent ? <Lc key={'p' + i} a={`${r.nome || `Rota ${i + 1}`}: ${+r.ent} × ${brl(parseBR(r.un) || 0)}`} b={brl((+r.ent || 0) * (parseBR(r.un) || 0))} /> : null))}
                {rotas.map((r, i) => (parseBR(r.fx) ? <Lc key={'f' + i} a={`${r.nome || `Rota ${i + 1}`}: valor fixo`} b={brl(parseBR(r.fx))} /> : null))}
                {previa.dep ? <Lc a="Despesas" b={'− ' + brl(previa.dep)} /> : null}
                {previa.bon ? <Lc a="Bônus" b={brl(previa.bon)} /> : null}
                <Lc a="Horas trabalhadas" b={previa.hr ? `${num(previa.hr, 2)} h` : '— informe início e término'} />
                {previa.hr ? <Lc a="Ganho por hora (bruto)" b={brl(previa.gan / previa.hr)} /> : null}
              </View>
            ) : null}
          </>
        ) : <Text style={{ fontFamily: F.t, fontSize: 13, color: C.okText }}>{num(previa.hr, 2)} h · bônus {brl(previa.bon)}</Text>}
      </View>
      <Botao titulo={indo ? 'Salvando…' : 'Salvar dia'} off={indo || !!travaData} onPress={salvar} />
      {data && antigo ? <Botao tipo="sec" titulo="Compartilhar resumo do dia" onPress={async () => {
        try { await Share.share({ message: CALC.resumoTexto(data, antigo, dono?.nome) }); } catch { avisar('Não foi possível compartilhar', 'Tente de novo.'); }
      }} /> : null}
      {data && antigo && !travaData ? <Botao tipo="perigo" titulo="Excluir dia" onPress={() =>
        confirmar('Excluir dia', `O registro de ${dbr(data)} será apagado.`, async () => { sujo.v = false; await app.excluirDia(quem, data, vAberto); nav.voltar(); })} /> : null}
    </>
  );
}

// uma rota só aparece solta na tela, como na versão web; com várias, cada uma ganha seu cartão
const Caixa = ({ unica, children }: { unica: boolean; children: React.ReactNode }) =>
  unica ? <View style={{ gap: E.s3 }}>{children}</View> : <Card>{children}</Card>;

const Lc = ({ a, b }: { a: string; b: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
    <Text style={{ fontFamily: F.t, fontSize: 13, color: C.okText, flexShrink: 1 }}>{a}</Text>
    <Text style={{ fontFamily: F.t, fontSize: 13, color: C.okText }}>{b}</Text>
  </View>
);
