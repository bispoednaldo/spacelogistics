// Regra de pagamento de uma empresa: por semana, quinzena, mês ou outro intervalo. Formato em src/calc.js
import React from 'react';
import type { EmpPag, RegraPag } from '../calc';
import { Campo, Par, Seletor } from '../ui';
import { dataBR, deBR, mascaraData } from '../format';

// tudo em texto, como os campos: trocar o tipo não perde o que já foi preenchido
export type FormPag = { t: 'sem' | 'qui' | 'mes' | 'dias'; pg1: string; pg2: string; semFecha: string; semDia: string; mais: string; mesFecha: string; mesDia: string; cada: string; ini: string; apos: string };
const tx = (v?: number) => (v ? String(v) : '');
export function pagForm(e?: Partial<EmpPag>): FormPag {
  const g = e?.pag, f: FormPag = { t: g?.t || 'qui', pg1: tx(e?.pg1), pg2: tx(e?.pg2), semFecha: '6', semDia: '5', mais: '0', mesFecha: '31', mesDia: '', cada: '', ini: '', apos: '' };
  if (g?.t === 'sem') return { ...f, semFecha: String(g.fecha), semDia: String(g.dia), mais: String(g.mais || 0) };
  if (g?.t === 'mes') return { ...f, mesFecha: String(g.fecha), mesDia: String(g.dia) };
  if (g?.t === 'dias') return { ...f, cada: String(g.cada), ini: dataBR(g.ini), apos: String(g.apos || 0) };
  return f;
}
export function pagLimpo(f: FormPag): { pg1: number; pg2: number; pag: RegraPag | null } {
  return { pg1: +f.pg1 || 0, pg2: +f.pg2 || 0,
    pag: f.t === 'sem' ? { t: 'sem', fecha: +f.semFecha, dia: +f.semDia, mais: +f.mais } : f.t === 'mes' ? { t: 'mes', fecha: +f.mesFecha, dia: +f.mesDia } : f.t === 'dias' ? { t: 'dias', cada: +f.cada, ini: deBR(f.ini) || '', apos: +f.apos || 0 } : null };
}
const entre = (v: string, a: number, b: number) => v !== '' && +v >= a && +v <= b;
export type ErroPag = { campo: keyof FormPag; msg: string; vazio: boolean } | null;
export function pagErro(f: FormPag): ErroPag {
  const e = (campo: keyof FormPag, msg: string): ErroPag => ({ campo, msg, vazio: f[campo] === '' });
  if (f.t === 'qui') return f.pg1 && !entre(f.pg1, 1, 31) ? e('pg1', 'Informe um dia de 1 a 31.') : f.pg2 && !entre(f.pg2, 1, 31) ? e('pg2', 'Informe um dia de 1 a 31.') : null;
  if (f.t === 'mes') return entre(f.mesDia, 1, 31) ? null : e('mesDia', 'Informe em que dia do mês a empresa paga, de 1 a 31.');
  if (f.t === 'dias') return !entre(f.cada, 1, 31) ? e('cada', 'Informe o intervalo, de 1 a 31 dias.') : f.apos && !entre(f.apos, 0, 45) ? e('apos', 'Informe de 0 a 45 dias.') : !deBR(f.ini) ? e('ini', 'Informe a data em que um período começa.') : null;
  return null;
}
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'].map((t, i) => [String(i), t] as [string, string]);
export function CamposPagamento({ pg, mudar }: { pg: FormPag; mudar: (p: Partial<FormPag>) => void }) {
  const er = pagErro(pg);
  const num = (k: keyof FormPag, rotulo: string, placeholder: string) => (
    <Campo rotulo={rotulo} value={pg[k]} onChangeText={(t) => mudar({ [k]: t.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={2} placeholder={placeholder} erro={!!er && er.campo === k && !er.vazio && 'Confira o número'} />
  );
  return (
    <>
      <Seletor rotulo="Como esta empresa paga" valor={pg.t} onChange={(t) => mudar({ t })} opcoes={[['sem', 'Por semana'], ['qui', 'Por quinzena'], ['mes', 'Por mês'], ['dias', 'Outro intervalo de dias']]} />
      {pg.t === 'qui' ? <Par style={{ alignItems: 'flex-start' }}>{num('pg1', '1ª quinzena (1 a 15)', 'Dia. Ex.: 5')}{num('pg2', '2ª quinzena (16 ao fim)', 'Dia. Ex.: 20')}</Par> : null}
      {pg.t === 'sem' ? <>
        <Par><Seletor rotulo="A semana fecha em" valor={pg.semFecha} onChange={(semFecha) => mudar({ semFecha })} opcoes={DIAS} /><Seletor rotulo="Dia do pagamento" valor={pg.semDia} onChange={(semDia) => mudar({ semDia })} opcoes={DIAS} /></Par>
        <Seletor rotulo="Quando paga" valor={pg.mais} onChange={(mais) => mudar({ mais })} opcoes={[['0', 'Logo depois de fechar'], ['1', '1 semana depois'], ['2', '2 semanas depois'], ['3', '3 semanas depois']]} />
      </> : null}
      {pg.t === 'mes' ? <Par style={{ alignItems: 'flex-start' }}>
        <Seletor rotulo="O mês fecha no" valor={pg.mesFecha} onChange={(mesFecha) => mudar({ mesFecha })} opcoes={[['31', 'Último dia'], ...Array.from({ length: 30 }, (_, i) => [String(i + 1), `Dia ${i + 1}`] as [string, string])]} />
        {num('mesDia', 'Dia do pagamento', 'Ex.: 10')}
      </Par> : null}
      {pg.t === 'dias' ? <>
        <Par style={{ alignItems: 'flex-start' }}>{num('cada', 'A cada quantos dias', 'Ex.: 10')}{num('apos', 'Paga quantos dias depois', 'Ex.: 5')}</Par>
        <Campo rotulo="Um período começa em" value={pg.ini} onChangeText={(t) => mudar({ ini: mascaraData(t) })} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/aaaa" erro={!!er && er.campo === 'ini' && pg.ini.length === 10 && 'Data inválida'} />
      </> : null}
    </>
  );
}
