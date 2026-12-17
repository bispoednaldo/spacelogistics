import React, { useEffect, useState } from 'react';
import { avisar, useApp } from '../store';
import { Botao, Card, Chips, SeletorMes, T } from '../ui';
import { brl, dataBR, num, pct, somaMes } from '../format';
import { daEmpresa, somar } from '../stats';
import { compartilharPdf, compartilharTexto } from '../arquivos';

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
// evita que um texto digitado vire fórmula na planilha
const cel = (v: string) => '"' + (/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"';

export default function Relatorios() {
  const app = useApp(), hoje = app.hoje(), G = app.gestor;
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [mot, setMot] = useState('');
  const [emp, setEmp] = useState('');
  useEffect(() => { app.garantirMes(mes); app.garantirMes(somaMes(mes, -1)); }, [mes, app.boot]);
  const filtrar = (m: string) => app.registros.filter((r) => r.data.startsWith(m) && (!mot || r.mot === mot))
    .flatMap((r) => { if (!emp) return [r]; const d = daEmpresa(r.dia, emp); return d ? [{ ...r, dia: d }] : []; })
    .slice().reverse();
  const L = filtrar(mes), s = somar(L), a = somar(filtrar(somaMes(mes, -1)));
  const liquido = !G && !emp;
  const cab = ['Data', ...(G ? ['Motorista'] : []), 'Entregues', 'Insucessos', 'Horas', 'Ganho', ...(liquido ? ['Despesas', 'Líquido'] : [])];
  const linhas = L.map((r) => [dataBR(r.data), ...(G ? [app.nome(r.mot)] : []), num(r.dia.ent), num(r.dia.fal), num(r.dia.hr, 2), num(r.dia.gan, 2),
    ...(liquido ? [num(r.dia.dep || 0, 2), num(r.dia.gan - (r.dia.dep || 0), 2)] : [])]);
  const titulo = [`Relatório ${mes.slice(5)}/${mes.slice(0, 4)}`, mot ? app.nome(mot) : '', emp ? app.empresas.find((e) => e.id === emp)?.nome : ''].filter(Boolean).join(' · ');
  const vazio = () => (!L.length ? (avisar('Sem registros', 'Não há dados no período escolhido.'), true) : false);

  return (
    <>
      <T v="h1">Relatórios</T>
      <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />
      {G ? <Chips opcoes={[['', 'Todos os motoristas'], ...app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome] as [string, string])]} valor={mot} onChange={setMot} /> : null}
      <Chips opcoes={[['', 'Todas as empresas'], ...app.empresas.map((e) => [e.id, e.nome] as [string, string])]} valor={emp} onChange={setEmp} />
      <Card>
        <T v="h2">{brl(liquido ? s.liq : s.ger)}</T>
        <T>{num(s.dias)} dias · {num(s.ent)} entregues · taxa {pct(s.suc)}</T>
        <T v="mut">Mês anterior: {brl(liquido ? a.liq : a.ger)} · {num(a.ent)} entregues · taxa {pct(a.suc)}</T>
      </Card>
      <Botao titulo="Compartilhar PDF" onPress={() => vazio() || compartilharPdf(
        `<html><head><meta charset="utf-8"><style>body{font-family:sans-serif;color:#0B1F3A;padding:24px}h1{border-bottom:4px solid #FF6A1F;padding-bottom:8px;font-size:20px}table{width:100%;border-collapse:collapse;font-size:11px}th{background:#0B1F3A;color:#fff}th,td{padding:5px;border-bottom:1px solid #D9E0EC;text-align:left}</style></head><body>
        <p><b>SPACE LOGISTICS</b></p><h1>${esc(titulo)}</h1><p>Total ${brl(liquido ? s.liq : s.ger)} · ${num(s.ent)} entregues · taxa ${pct(s.suc)}<br>Mês anterior: ${brl(liquido ? a.liq : a.ger)} · taxa ${pct(a.suc)}</p>
        <table><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr>${linhas.map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></body></html>`)} />
      <Botao tipo="sec" titulo="Compartilhar CSV (abre no Excel)" onPress={() => vazio() ||
        compartilharTexto(`relatorio-${mes}.csv`, '\ufeff' + [cab, ...linhas].map((l) => l.map(cel).join(';')).join('\r\n'), 'text/csv')} />
    </>
  );
}
