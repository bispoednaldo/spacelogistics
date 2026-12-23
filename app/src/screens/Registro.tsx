import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sujo } from '../lembrar';
import { Pressable, Share, Text, View } from 'react-native';
import CALC from '../calc';
import { avisar, confirmar, useApp } from '../store';
import { useNav } from '../nav';
import { Botao, Campo, Card, Chips, Icone, MesEstado, Par, Seletor, T, TI, s } from '../ui';
import { C, E, F } from '../theme';
import { brl, dataBR, dbr, deBR, horaValida, mascaraData, mascaraHora, num, parseBR } from '../format';
import { api, errMsg } from '../api';
import { SeloConferir } from '../analises';
import { mesclarComNomes, travaSalvar } from '../registroLogica';

const CATS = ['Combustível', 'Alimentação', 'Manutenção', 'Pedágio / Estacionamento', 'Lavagem', 'Multa', 'Outros'];
type R = { i0?: number; nome: string; emp: string; ent: string; fal: string; par: string; km: string; ini: string; fim: string; un: string; fx: string; bex: string };
const hora = (t: string) => (t.length === 4 ? '0' + t : t);
const txt = (v?: number) => (v ? String(v).replace('.', ',') : '');

export default function Registro({ data: pedida, mot, rota }: { data?: string; mot?: string; rota?: { data: string; ini: string; fim: string } }) {
  const app = useApp(), nav = useNav(), G = app.gestor;
  const motoristas = app.boot!.usuarios.filter((u) => u.motorista && u.ativo);
  // data pedida (lembrete, calendário) sem registro ainda: é um dia novo que já abre nela, com rascunho e soma de rotas
  const [data] = useState(() => (pedida && app.registros.some((r) => r.data === pedida && r.mot === (mot || app.eu.id)) ? pedida : undefined));
  const [quem, setQuem] = useState(mot || (G ? motoristas[0]?.id || '' : app.eu.id));
  const antigo = data ? app.registros.find((r) => r.data === data && r.mot === quem)?.dia : undefined;
  const dono = app.boot!.usuarios.find((u) => u.id === quem);
  const emps = app.empresas.filter((e) => !dono?.emps.length || dono.emps.includes(e.id));
  const nova = (): R => ({ nome: '', emp: emps[0]?.id || '', ent: '', fal: '', par: '', km: '', ini: '', fim: '', un: txt(emps[0]?.un), fx: txt(emps[0]?.fx), bex: '' });
  // vindo do cronômetro: primeira rota já com início e término
  const primeira = (): R => (rota ? { ...nova(), ini: rota.ini, fim: rota.fim } : nova());
  const diaNovo = rota?.data || pedida || app.hoje();
  const [quando, setQuando] = useState(dataBR(data || diaNovo));
  const trava = useRef(travaSalvar()).current;
  const [rotas, setRotas] = useState<R[]>(() => antigo ? antigo.rotas.map((r, i0) => ({
    i0,
    nome: r.nome, emp: r.emp, ent: String(r.ent), fal: String(r.fal), par: txt(r.par), km: txt(r.km), ini: r.ini, fim: r.fim, un: txt(r.un), fx: txt(r.fx), bex: txt(r.bex),
  })) : [primeira()]);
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
  const [aoAbrir, setAoAbrir] = useState(agora);
  const salvo = useRef(false); // depois de salvar, nenhum redesenho volta a dizer que há algo a perder
  sujo.v = !salvo.current && agora !== aoAbrir;
  useEffect(() => () => { sujo.v = false; }, []);

  // rascunho: um dia novo em preenchimento sobrevive a fechar o app (chave por usuário e data, só neste aparelho, vale 24 h)
  const kd = deBR(quando);
  // o rascunho do cronômetro é separado: nem o antigo atropela os horários da rota, nem ele apaga o antigo
  const pre = rota ? 'rascrota_' : 'rasc_', marca = rota ? rota.data + '|' + rota.ini + '|' + rota.fim : '';
  const chaveUlt = pre + 'ult_' + app.eu.id;
  const [recuperado, setRecuperado] = useState(false);
  const rasPronto = useRef(false);
  const restaurado = useRef('');
  useEffect(() => {
    if (data) { rasPronto.current = true; return; }
    (async () => {
      try {
        const ult = await AsyncStorage.getItem(chaveUlt);
        const t = ult ? await AsyncStorage.getItem(pre + app.eu.id + '_' + ult) : null;
        const r = t ? JSON.parse(t) : null;
        if (r && (r.marca || '') === marca && Date.now() - r.t < 24 * 3600e3 && Array.isArray(r.rotas) && r.rotas.length) {
          const ok = (!pedida || r.quando === dataBR(pedida)) && (!G || app.boot!.usuarios.some((u) => u.id === r.quem && u.motorista && u.ativo)); // tocou numa data: o rascunho de outro dia não entra nela
          if (ok) {
            if (G) setQuem(r.quem);
            restaurado.current = JSON.stringify([r.quando, r.rotas, r.desp || []]);
            setQuando(r.quando); setRotas(r.rotas); setDesp(r.desp || []); setDespAberta((r.desp || []).length > 0); setRecuperado(true);
          }
        } else if (ult) { await AsyncStorage.multiRemove([chaveUlt, pre + app.eu.id + '_' + ult]); }
      } catch { /* sem rascunho */ }
      rasPronto.current = true;
    })();
  }, []);
  useEffect(() => {
    if (data || !rasPronto.current || !sujo.v || agora === restaurado.current) return; // recuperado e ainda intacto: mantém a validade original
    const chave = pre + app.eu.id + '_' + (kd || 'sem-data');
    const t = setTimeout(() => {
      AsyncStorage.multiSet([[chave, JSON.stringify({ t: Date.now(), marca, quem, quando, rotas, desp })], [chaveUlt, kd || 'sem-data']]).catch(() => {});
    }, 700);
    return () => clearTimeout(t);
  }, [agora, quem]);
  const limparRascunho = () => AsyncStorage.getItem(chaveUlt).then(async (u) => { if (u) await AsyncStorage.multiRemove([chaveUlt, pre + app.eu.id + '_' + u]); }).catch(() => {});
  const descartarRascunho = () => {
    setRecuperado(false); limparRascunho();
    setQuando(dataBR(diaNovo)); setRotas([primeira()]); setDesp([]); setDespAberta(false);
    setAoAbrir(JSON.stringify([dataBR(diaNovo), [primeira()], []]));
  };
  const mesDigitado = deBR(quando)?.slice(0, 7);
  useEffect(() => { if (mesDigitado) app.garantirMes(mesDigitado); }, [mesDigitado]);

  if (!emps.length) return <Card><T>{G ? 'Cadastre uma empresa e um motorista antes de registrar.' : 'Nenhuma empresa liberada para você. Fale com o gestor.'}</T></Card>;
  if (!quem) return <Card><T>Cadastre um motorista antes de registrar.</T></Card>;

  const k = deBR(quando);
  // motorista: o servidor descarta valor por pacote, fixo e bônus manual. A prévia usa os da empresa (ou os já gravados na rota aberta)
  const efe = (r: R) => {
    if (G) return { un: parseBR(r.un), fx: parseBR(r.fx), bex: parseBR(r.bex) };
    const ja = r.i0 != null ? antigo?.rotas[r.i0] : undefined, em = app.empresas.find((e) => e.id === r.emp);
    return ja && ja.emp === r.emp ? { un: +ja.un || 0, fx: +ja.fx || 0, bex: +ja.bex || 0 } : { un: em?.un || 0, fx: em?.fx || 0, bex: 0 };
  };
  const muda = (i: number, p: Partial<R>) => setRotas((L) => L.map((r, j) => (j === i ? { ...r, ...p } : r)));
  // dia novo numa data que já tem registro: as rotas novas são acrescentadas às existentes
  // o dia somado e a versão dele são lidos juntos, no mesmo instante: o envio parte da versão do dia que foi somado
  const snap = !data ? app.diaEVersao(quem, k) : undefined;
  const jaDia = snap?.dia, vSnap = snap?.v;
  const montar = (junto?: any) => {
    const E = app.empresas;
    const novas = rotas.map((r) => ({
      i0: r.i0, nome: r.nome, emp: r.emp, mot: quem, ent: parseBR(r.ent), fal: parseBR(r.fal), par: parseBR(r.par), km: parseBR(r.km), ini: hora(r.ini), fim: hora(r.fim), ...efe(r),
    }));
    const d = CALC.montarDia(k || app.hoje(), junto ? mesclarComNomes(junto.rotas, novas) : novas,
    [...(junto?.desp || []), ...desp.map((x) => ({ cat: x.cat, val: parseBR(x.val), mot: quem }))].map((x: any) => ({ ...x, val: typeof x.val === 'number' ? x.val : parseBR(x.val) })), junto?.obs || '', junto || antigo || null,
    { E, mdef: quem, empNome: (id: string) => E.find((e) => e.id === id)?.nome || 'Empresa', motNome: () => dono?.nome || '' });
    delete d.base;
    return d;
  };
  // com dia já existente, a prévia é a do dia somado (rotas existentes + novas)
  const previa = montar(jaDia);
  // nome que cada rota vai receber; somando a um dia existente, continua a sequência dele
  const nomes: string[] = jaDia ? previa.rotas.slice(-rotas.length).map((r: any) => r.nome) : rotas.map((r, i) => r.nome.trim() || CALC.nomeAuto(i));
  const ganhoNovas = jaDia ? previa.gan - (+jaDia.gan || 0) : previa.gan;
  const travaData = k && app.travado(k, quem) ? k : data && app.travado(data, quem) ? data : null;
  const pedido = travaData ? app.boot!.pedidos.find((p) => p.data === travaData && p.mot === app.eu.id) : null;

  const salvar = async () => {
    if (trava.ativa) return;
    setMarcar(true);
    if (!k) return avisar('Data inválida', 'Use o formato dia/mês/ano.');
    if (rotas.some((r) => r.ent.trim() === '' || r.fal.trim() === '' || !r.ini || !r.fim)) return avisar('Campos obrigatórios', 'Preencha entregues, insucessos, início e término.');
    if (rotas.some((r) => !horaValida(r.ini) || !horaValida(r.fim))) return avisar('Horário inválido', 'Use o formato 08:30.');
    const sp = G ? rotas.findIndex((r) => !parseBR(r.un) && !parseBR(r.fx)) : -1;
    if (sp >= 0) { setAberta(sp); return avisar('Falta o valor da rota', 'Informe o valor por pacote ou o valor fixo. Sem ele, o ganho do dia ficaria zerado.'); }
    // os mesmos limites do servidor, avisados antes de enviar
    if (rotas.some((r) => [r.ent, r.fal, r.par].some((v) => +v > 5000))) return avisar('Quantidade fora do limite', 'Entregues, insucessos e paradas vão de 0 a 5.000 por rota.');
    const pr = rotas.find((r) => +r.par > (+r.ent || 0) + (+r.fal || 0));
    if (pr) return avisar('Confira as paradas', `As paradas (${+pr.par}) não podem superar entregues + insucessos (${(+pr.ent || 0) + (+pr.fal || 0)}).`);
    const gravar = async () => {
      if (!trava.entrar()) return; // duplo toque: a ref é síncrona, o estado não
      setIndo(true);
      // só deixa de ser "alterado" depois que o envio terminou bem; se falhar o formulário continua como está
      let ok = false;
      try {
        const dia = previa;
        const aceito = await app.salvarDia(quem, k, dia, dia.desp.map((x: any) => ({ cat: x.cat, val: x.val })), data, data ? vAberto : vSnap);
        ok = true;
        if (jaDia && aceito) avisar('Rota adicionada', `Rota adicionada ao dia ${dbr(k)}.`);
      } catch (e) {
        avisar('Não foi possível salvar', errMsg(e));
      } finally {
        setIndo(false); trava.sair();
      }
      if (ok) { salvo.current = true; sujo.v = false; if (!data) limparRascunho(); if (rota) await app.salvarRota(null); nav.voltar(); }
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
      <Par>
          <Campo rotulo="Data" value={quando} onChangeText={(t) => setQuando(mascaraData(t))} keyboardType="number-pad" erro={marcar && !k ? 'Data inválida' : false} />
          <Seletor rotulo="Empresa" opcoes={emps.map((e) => [e.id, e.nome] as [string, string])} valor={rotas[0].emp} onChange={(v) => { const e = emps.find((x) => x.id === v)!; muda(0, { emp: v, un: txt(e.un), fx: txt(e.fx) }); }} />
      </Par>

      {G && data && app.motivosDe(quem, data) ? <SeloConferir motivos={app.motivosDe(quem, data)!} /> : null}
      {mesDigitado ? <MesEstado mes={mesDigitado} /> : null}
      {recuperado ? (
        <Card accessibilityRole="alert" style={{ borderColor: C.warn, backgroundColor: C.warnBg }}>
          <T v="b">Rascunho recuperado</T>
          <T v="mut">Você tinha um lançamento em andamento. Confira os campos e salve.</T>
          <Botao tipo="sec" titulo="Descartar rascunho" onPress={() => confirmar('Descartar o rascunho?', 'O que foi recuperado será apagado.', descartarRascunho)} />
        </Card>
      ) : null}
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
          {rotas.length > 1 ? <T v="h2">{nomes[i]}</T> : null}
          {i === 0 ? null : <Chips opcoes={emps.map((e) => [e.id, e.nome] as [string, string])} valor={r.emp} onChange={(v) => { const e = emps.find((x) => x.id === v)!; muda(i, { emp: v, un: txt(e.un), fx: txt(e.fx) }); }} />}
          <Par>
            <Campo rotulo="Entregues *" value={r.ent} onChangeText={(t) => muda(i, { ent: t.replace(/\D/g, '') })} keyboardType="number-pad" erro={marcar && r.ent === ''} />
            <Campo rotulo="Insucessos *" value={r.fal} onChangeText={(t) => muda(i, { fal: t.replace(/\D/g, '') })} keyboardType="number-pad" erro={marcar && r.fal === ''} />
          </Par>
          <Par>
            <Campo rotulo="Início *" value={r.ini} placeholder="08:00" onChangeText={(t) => muda(i, { ini: mascaraHora(t) })} keyboardType="number-pad" erro={marcar && (!r.ini ? true : !horaValida(r.ini) ? 'Hora inválida' : false)} />
            <Campo rotulo="Término *" value={r.fim} placeholder="17:00" onChangeText={(t) => muda(i, { fim: mascaraHora(t) })} keyboardType="number-pad" erro={marcar && (!r.fim ? true : !horaValida(r.fim) ? 'Hora inválida' : false)} />
            <Campo rotulo="Paradas" value={r.par} onChangeText={(t) => muda(i, { par: t.replace(/\D/g, '') })} keyboardType="number-pad" />
          </Par>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta === i }} onPress={() => setAberta(aberta === i ? null : i)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <TI n={aberta === i ? 'chevron_b' : 'avancar'} cor={C.act}>{G ? 'Valor por pacote e detalhes da rota' : 'Detalhes da rota'}</TI>
          </Pressable>
          {aberta === i ? <>
            <Campo rotulo="Nome da rota (opcional)" value={r.nome} placeholder={nomes[i]} onChangeText={(t) => muda(i, { nome: t })} maxLength={40} />
            {G ? <>
              <Par>
                <Campo rotulo="R$ por pacote" value={r.un} onChangeText={(t) => muda(i, { un: t })} keyboardType="decimal-pad" />
                <Campo rotulo="Fixo (R$)" value={r.fx} onChangeText={(t) => muda(i, { fx: t })} keyboardType="decimal-pad" />
              </Par>
              <Campo rotulo="Bônus manual (R$)" value={r.bex} onChangeText={(t) => muda(i, { bex: t })} keyboardType="numeric" />
            </> : (
              <T v="mut">Valor por pacote {brl(efe(r).un)}{efe(r).fx ? ` · fixo ${brl(efe(r).fx)}` : ''}: definidos pelo gestor para a empresa.</T>
            )}
          </> : null}
          {rotas.length > 1 ? <Botao tipo="perigo" titulo="Remover rota" rotulo={`Remover rota ${i + 1}`} onPress={() => setRotas((L) => L.filter((_, j) => j !== i))} /> : null}
        </Caixa>
      ))}
      <Botao tipo="sec" icone="mais_um" titulo="Adicionar rota" onPress={() => setRotas((L) => { // como na web: repete a empresa e o preço da última e começa quando ela terminou
        const u = L[L.length - 1], n = nova(); return [...L, u && emps.some((e) => e.id === u.emp) ? { ...n, emp: u.emp, un: u.un, fx: u.fx, ini: u.fim } : n];
      })} />

      {!G && quem === app.eu.id ? (
        <View style={{ gap: E.s3 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: despAberta }} onPress={() => setDespAberta(!despAberta)}
            style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: E.s2, paddingHorizontal: E.s4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.ctl, borderRadius: 14, backgroundColor: C.card }}>
            <Icone n="cadeado" size={16} cor={C.tx} />
            <T v="b" style={{ flex: 1, fontSize: 14 }} >Despesas · só neste aparelho</T>
            {previa.dep ? <T v="b" cor={C.act}>{brl(previa.dep)}</T> : <TI n="mais_um" cor={C.act}>Adicionar</TI>}
          </Pressable>
          {despAberta ? (
            <Card>
              {desp.map((d, i) => (
                <View key={i} style={{ gap: 8 }}>
                  <Chips opcoes={CATS.map((c) => [c, c] as [string, string])} valor={d.cat} onChange={(v) => setDesp((L) => L.map((x, j) => (j === i ? { ...x, cat: v } : x)))} />
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                    <Campo rotulo="Valor (R$)" style={{ flex: 1 }} value={d.val} keyboardType="decimal-pad" onChangeText={(t) => setDesp((L) => L.map((x, j) => (j === i ? { ...x, val: t } : x)))} />
                    <Botao tipo="perigo" titulo="Remover" rotulo={`Remover despesa ${i + 1}`} onPress={() => setDesp((L) => L.filter((_, j) => j !== i))} />
                  </View>
                </View>
              ))}
              <Botao tipo="sec" icone="mais_um" titulo="Adicionar despesa" onPress={() => setDesp((L) => [...L, { cat: CATS[0], val: '' }])} />
              <T v="mut">Ficam só neste aparelho: o gestor não as vê.</T>
            </Card>
          ) : null}
        </View>
      ) : null}

      <View style={{ backgroundColor: C.okBg, borderRadius: 14, padding: E.s4, gap: E.s1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Text style={{ fontFamily: F.t, fontSize: 14, color: C.okText }}>{jaDia ? 'Total do dia' : G ? 'Ganho do dia' : 'Ganho estimado'}</Text>
            <Text style={{ fontFamily: F.h, fontSize: previa.gan >= 10000 ? 24 : 28, color: C.okText }}>{brl(previa.gan)}</Text>
            {jaDia ? <Text style={{ fontFamily: F.t, fontSize: 13, color: C.okText }}>{`Novas rotas: ${brl(ganhoNovas)} · já registrado: ${brl(+jaDia.gan || 0)}`}</Text> : null}
          </View>
          {!G ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: F.t, fontSize: 14, color: C.okText }}>Líquido para você</Text>
              <Text style={{ fontFamily: F.h, fontSize: 18, color: C.okText }}>{brl(previa.gan - previa.dep)}</Text>
            </View>
          ) : null}
        </View>
        {(
          <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: calc }} onPress={() => setCalc(!calc)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <TI n={calc ? 'chevron_b' : 'avancar'} cor={C.okText} style={{ fontSize: 14 }}>Ver cálculo</TI>
            </Pressable>
            {calc ? (
              <View style={{ gap: 2 }}>
                {previa.rotas.map((r: any, i: number) => (r.ent ? <Lc key={'p' + i} a={`${r.nome || CALC.nomeAuto(i)}: ${r.ent} × ${brl(r.un)}`} b={brl(r.ent * r.un)} /> : null))}
                {previa.rotas.map((r: any, i: number) => (r.fx ? <Lc key={'f' + i} a={`${r.nome || CALC.nomeAuto(i)}: valor fixo`} b={brl(r.fx)} /> : null))}
                {previa.dep ? <Lc a="Despesas" b={'− ' + brl(previa.dep)} /> : null}
                {previa.bon ? <Lc a="Bônus automático" b={brl(previa.bon)} /> : null}
                {previa.bex ? <Lc a="Bônus manual" b={brl(previa.bex)} /> : null}
                <Lc a="Horas trabalhadas" b={previa.hr ? CALC.fmtH(previa.hr) : '— informe início e término'} />
                {previa.hr ? <Lc a="Ganho por hora (bruto)" b={brl(previa.gan / previa.hr)} /> : null}
              </View>
            ) : null}
          </>
        )}
      </View>
      <Botao titulo={indo ? 'Salvando…' : 'Salvar dia'} off={indo || !!travaData || (!!mesDigitado && app.mesEstado(mesDigitado).estado !== 'ok')} onPress={salvar} />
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
