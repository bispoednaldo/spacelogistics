import { FOGUETE } from './icones';

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const simbolo = () => `<svg width="52" height="52" viewBox="0 0 100 100"><rect x="3" y="3" width="94" height="94" rx="24" fill="#fff"/><g transform="translate(7 0) skewX(-8)"><path d="M71 29H41A10.5 10.5 0 0 0 41 50H59A10.5 10.5 0 0 1 59 71H34" fill="none" stroke="#0B1F3A" stroke-width="11"/><path d="M50 42V58" stroke="#fff" stroke-width="3.6"/></g><circle cx="76.2" cy="27" r="11.5" fill="#FF6A1F"/><circle cx="76.2" cy="27" r="5" fill="#fff"/><g transform="translate(32 68) rotate(45) translate(-8 -8) scale(1.55)">${FOGUETE.map((d) => `<path d="${d}" fill="#18C7D8" stroke="#fff" stroke-width=".6"/>`).join('')}</g></svg>`;

export function htmlRelatorio(r: { titulo: string; faixa: string; indicadores: [string, string][]; resumos: string[]; comp: string; cab: string[]; linhas: string[][] }) {
  return `<html><head><meta charset="utf-8"><style>
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#0B1F3A}
header{display:flex;align-items:center;gap:12px;background:#0B1F3A;color:#fff;padding:14px 24px;border-bottom:5px solid #FF6A1F}
.wm{font-weight:700;line-height:1.3}.wm b{display:block;font-size:17px;letter-spacing:.3em}.wm span{font-size:10px;letter-spacing:.3em}
h1{margin:0 0 0 auto;font-size:15px;text-align:right}main{padding:18px 24px}
p.res{margin:3px 0;font-size:11px}.ind{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.ind div{width:22%;border:1px solid #CFD8E8;border-radius:6px;padding:6px}.ind small{display:block;font-size:9px;color:#56627A}.ind b{font-size:13px}
table{width:100%;border-collapse:collapse;font-size:11px}th{background:#0B1F3A;color:#fff}th,td{padding:5px;text-align:left}tr:nth-child(odd) td{background:#F2F5FA}
footer{padding:0 24px;font-size:9px;color:#56627A}</style></head><body>
<header>${simbolo()}<div class="wm"><b>SPACE</b><span>LOGISTICS</span></div><h1>${esc(r.titulo)}</h1></header>
<main><p><b>${esc(r.faixa)}</b><br>${esc(r.comp)}</p>
<div class="ind">${r.indicadores.map(([l, v]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join('')}</div>
${r.resumos.map((x) => `<p class="res">${esc(x)}</p>`).join('')}
<table><tr>${r.cab.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${r.linhas.map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></main>
<footer>Space Logistics | valores em reais (R$)</footer></body></html>`;
}
