import { FOGUETE, FOGUETE_DECOLAGEM, ICONES } from './icones';

const esc = (t: string) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const simbolo = (n: number) => `<svg width="${n}" height="${n}" viewBox="0 0 100 100"><rect x="3" y="3" width="94" height="94" rx="24" fill="#fff"/><g transform="translate(7 0) skewX(-8)"><path d="M71 29H41A10.5 10.5 0 0 0 41 50H59A10.5 10.5 0 0 1 59 71H34" fill="none" stroke="#0B1F3A" stroke-width="11"/><path d="M50 42V58" stroke="#fff" stroke-width="3.6"/></g><circle cx="76.2" cy="27" r="11.5" fill="#FF6A1F"/><circle cx="76.2" cy="27" r="5" fill="#fff"/><g transform="translate(32 68) rotate(45) translate(-8 -8) scale(1.55)">${FOGUETE.map((d) => `<path d="${d}" fill="#18C7D8" stroke="#fff" stroke-width=".6"/>`).join('')}</g></svg>`;

export type DadosRelatorio = {
  titulo: string; sub: string; escopo?: 'Motorista' | 'Empresa'; faixa: string; ini: string; fim: string;
  heroRotulo: string; compG: string; compGUp: boolean; heroValor: string; comp: string;
  taxa: number; ent: string; fal: string; taxaTxt: string;
  indicadores: [string, [string, string][]][]; // blocos: título e cards; cada bloco ocupa uma linha
  tabelas: { titulo: string; cab: string[]; linhas: string[][]; total?: string[]; esq?: number }[];
  nota: string;
  status?: string; // ex.: situação do pagamento da quinzena
};

// Papel timbrado da marca: faixa azul-órbita com a rota (origem quadrada, trajetória ciano, destino laranja),
// cartão de destaque em Azul Vetor, rodapé azul com o ponto laranja. 60% azul profundo e névoa, 30% azul e ciano, 10% laranja.
export function htmlRelatorio(r: DadosRelatorio) {
  const tx = Math.max(0, Math.min(1, isFinite(r.taxa) ? r.taxa : 0)) * 100;
  const tab = (t: DadosRelatorio['tabelas'][number]) => `
<section class="sec${t.linhas.length <= 8 ? ' keep' : ''}"><h2><i></i>${esc(t.titulo)}</h2>
<table><thead><tr>${t.cab.map((c, i) => `<th class="${i < (t.esq ?? 1) ? 'l' : 'r'}">${esc(c)}</th>`).join('')}</tr></thead>
<tbody>${t.linhas.map((l) => `<tr>${l.map((c, i) => `<td class="${i < (t.esq ?? 1) ? 'l' : 'r'}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
${t.total ? (() => { const e = t.esq ?? 1; return `<tfoot><tr><td class="l" colspan="${e}">${esc(t.total![0])}</td>${t.total!.slice(e).map((c) => `<td class="r">${esc(c)}</td>`).join('')}</tr></tfoot>`; })() : ''}</table></section>`;
  return `<html><head><meta charset="utf-8"><style>
@page{margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#0B1F3A;background:#fff;font-size:11px}
.top{position:relative;background:#0B1F3A;color:#fff;padding:22px 28px 30px;overflow:hidden}
.top svg.orb{position:absolute;right:-40px;top:-60px}
.brand{display:flex;align-items:center;gap:10px}.brand .wm b{display:block;font-size:16px;letter-spacing:.32em}.brand .wm span{font-size:9px;letter-spacing:.42em}
.top h1{position:relative;margin:18px 0 2px;font-size:22px;line-height:1.15}
.top p{position:relative;margin:0;font-size:11px;color:#C5D0E4}
.rota{position:absolute;left:28px;right:28px;bottom:11px;height:12px}
.rota .lin{position:absolute;left:10px;right:10px;top:5px;border-top:2px dotted #18C7D8}
.rota .o{position:absolute;left:0;top:1px;width:10px;height:10px;background:#18C7D8;border-radius:2px}
.rota .d{position:absolute;right:0;top:0;width:12px;height:12px;border-radius:50%;background:#FF6A1F;border:3.5px solid #FF6A1F;box-shadow:inset 0 0 0 3px #0B1F3A}
table.pg,table.pg>tbody>tr>td,table.pg>tfoot>tr>td{padding:0;border:0;background:none;display:table-cell;width:auto;font-size:11px}table.pg{display:table;width:100%;border-collapse:collapse}table.pg>tbody>tr{page-break-inside:auto;break-inside:auto}table.pg tfoot{display:table-footer-group}table.pg tbody tr:nth-child(even) td{background:none}main{padding:18px 28px 8px}
.hero{display:flex;gap:12px;margin-bottom:12px}
.big{flex:1.25;background:#1650E0;color:#fff;border-radius:14px;padding:14px 16px}
.big small{display:block;font-size:11px;color:#DCE6FF}.big b{display:block;font-size:30px;margin:4px 0 6px;letter-spacing:-.5px}.big em{display:inline-block;font-style:normal;font-weight:700;font-size:11px;border-radius:20px;padding:4px 11px;background:#fff}.big em.up{color:#0A6B30}.big em.dn{color:#B3261E}.big em.nd{background:transparent;border:1px solid #DCE6FF;color:#fff;font-weight:400}
.ms{flex:1;background:#F2F5FA;border:1px solid #D9E0EC;border-radius:14px;padding:14px 16px}
.ms small{display:block;font-size:11px;color:#56627A}.ms b{display:block;font-size:22px;margin:3px 0 9px}
.bar{position:relative;height:8px;border-radius:4px;background:#D9E0EC}.bar i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:#18C7D8}
.bar u{position:absolute;top:-2px;width:12px;height:12px;border-radius:50%;background:#FF6A1F;margin-left:-6px;border:2px solid #fff}
.ms span{display:block;margin-top:7px;font-size:10px;color:#56627A}
.nome{margin:0 0 12px;position:relative;background:#0B1F3A;border-radius:12px;padding:12px 18px 12px 22px;color:#fff;overflow:hidden}.nome:before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:#FF6A1F}.nome small{display:block;font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:#18C7D8;font-weight:700}.nome b{display:block;font-size:24px;margin-top:2px}.nome svg{position:absolute;right:18px;top:50%;margin-top:-24px;opacity:.16}
.bl{margin-bottom:10px;break-inside:avoid;page-break-inside:avoid}.bl p{margin:0 0 5px;font-size:10px;font-weight:700}.kpis{display:flex;gap:8px}
.k{flex:1 1 0;min-width:0;position:relative;background:#F2F5FA;border-radius:10px;padding:8px 10px 8px 14px}
.k:before{content:"";position:absolute;left:5px;top:8px;bottom:8px;width:3px;border-radius:2px;background:#18C7D8}
.k small{display:block;font-size:9px;color:#56627A}.k b{font-size:13px}
.sec{margin-top:16px;page-break-inside:auto}.sec.keep{break-inside:avoid;page-break-inside:avoid}
h2{display:flex;align-items:center;gap:7px;margin:0 0 6px;font-size:12.5px;break-after:avoid;page-break-after:avoid}h2 i{width:9px;height:9px;background:#18C7D8;border-radius:2px;display:block}
table{width:100%;border-collapse:collapse;font-size:10px}
thead{display:table-header-group}tr{page-break-inside:avoid}
th{background:#0B1F3A;color:#fff;padding:6px 6px;font-weight:700;font-size:9.5px}
td{padding:5px 6px;border-bottom:1px solid #E3E9F3}tbody tr:nth-child(even) td{background:#F2F5FA}
.l{text-align:left}.r{text-align:right}
tfoot td{font-weight:700;border-top:2px solid #0B1F3A;border-bottom:none;background:#fff}
.pag{margin:0 0 10px;padding:7px 12px;border-radius:10px;background:#E3F5EA;border:1px solid #12A150;color:#0A5C2E;font-weight:700;font-size:11px}.pag.ap{background:#FFF8E6;border-color:#F2B200;color:#7A5800}
.nota{margin-top:8px;font-size:9px;color:#56627A;break-before:avoid;page-break-before:avoid}
.foot{position:fixed;left:0;right:0;bottom:0;background:#0B1F3A;color:#fff;padding:12px 28px;display:flex;align-items:center;gap:9px;page-break-inside:avoid}
.foot .pt{width:12px;height:12px;border-radius:50%;background:#FF6A1F;box-shadow:inset 0 0 0 3.5px #0B1F3A;border:3.5px solid #FF6A1F;flex:none}
.foot b{font-size:10.5px}.foot span{display:block;font-size:8.5px;color:#C5D0E4;margin-top:2px}
</style></head><body>
<div class="top">
<svg class="orb" width="320" height="320" viewBox="0 0 320 320" fill="none" stroke="#18C7D8" stroke-opacity=".22"><circle cx="160" cy="160" r="150"/><circle cx="160" cy="160" r="108"/><circle cx="160" cy="160" r="66" stroke-dasharray="2 6" stroke-opacity=".4"/></svg>
<div class="brand">${simbolo(38)}<div class="wm"><b>SPACE</b><span>LOGISTICS</span></div></div>
<h1>${esc(r.titulo)}</h1><p>${esc(r.faixa)}${r.sub && !r.escopo ? ' · ' + esc(r.sub) : ''} · gerado em ${new Date().toLocaleDateString('pt-BR')}</p>
<div class="rota"><div class="o"></div><div class="lin"></div><div class="d"></div></div>
</div>
<table class="pg"><tbody><tr><td><main>
${r.escopo && r.sub ? `<div class="nome"><small>${r.escopo}</small><b>${esc(r.sub)}</b><svg width="48" height="48" viewBox="0 0 16 16" fill="#fff">${FOGUETE_DECOLAGEM.map((d) => `<path d="${d}"/>`).join('')}</svg></div>` : ''}
${r.status ? `<p class="pag${/pago/i.test(r.status) && !/a pagar/i.test(r.status) ? '' : ' ap'}">${esc(r.status)}</p>` : ''}
<div class="hero">
<div class="big"><small>${esc(r.heroRotulo)}</small><b>${esc(r.heroValor)}</b><em class="${r.compG.startsWith('Sem') ? 'nd' : r.compGUp ? 'up' : 'dn'}">${r.compG.startsWith('Sem') ? '' : `<svg width="9" height="9" viewBox="0 0 16 16" fill="currentColor">${ICONES[r.compGUp ? 'caret_c' : 'caret_b'].map((d) => `<path d="${d}"/>`).join('')}</svg> `}${esc(r.compG)}</em></div>
<div class="ms"><small>Taxa de sucesso</small><b>${esc(r.taxaTxt)}</b><div class="bar"><i style="width:${tx.toFixed(1)}%"></i><u style="left:${Math.max(2, Math.min(98, tx)).toFixed(1)}%"></u></div><span>${esc(r.ent)} entregues · ${esc(r.fal)} insucessos</span></div>
</div>
${r.indicadores.map(([t, L]) => `<div class="bl"><p>${esc(t)}</p><div class="kpis">${L.map(([l, v]) => `<div class="k"><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join('')}</div></div>`).join('')}
${r.tabelas.map(tab).join('')}
<p class="nota">${esc(r.nota)}${r.comp ? ' · ' + esc(r.comp) : ''}</p>
</main></td></tr></tbody><tfoot><tr><td><div style="height:50px"></div></td></tr></tfoot></table>
<div class="foot"><span class="pt"></span><div><b>Cada entrega, uma missão cumprida.</b><span>Space Logistics · valores em reais (R$)</span></div></div>
</body></html>`;
}
