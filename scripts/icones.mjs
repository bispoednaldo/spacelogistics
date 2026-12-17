// gera os ícones do app a partir do símbolo da marca (npm i -D sharp && node scripts/icones.mjs)
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const roc = JSON.parse(readFileSync(new URL('../src/icones.ts', import.meta.url), 'utf8').match(/FOGUETE = (\[.*?\]);/)[1]);
const sim = (sq, sk, fundo) => `<g>${fundo ? `<rect x="3" y="3" width="94" height="94" rx="24" fill="${sq}"/>` : ''}
<g transform="translate(7 0) skewX(-8)"><path d="M71 29H41A10.5 10.5 0 0 0 41 50H59A10.5 10.5 0 0 1 59 71H34" fill="none" stroke="${sk}" stroke-width="11"/><path d="M50 42V58" stroke="${sq}" stroke-width="3.6"/></g>
<circle cx="76.2" cy="27" r="11.5" fill="#FF6A1F"/><circle cx="76.2" cy="27" r="5" fill="${sq}"/>
<g transform="translate(32 68) rotate(45) translate(-8 -8) scale(1.55)">${roc.map((d) => `<path d="${d}" fill="#18C7D8" stroke="${sq}" stroke-width="0.6"/>`).join('')}</g></g>`;
const gerar = (nome, size, escala, fundo, corpo) => {
  const lado = 100 / escala, o = (lado - 100) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-o} ${-o} ${lado} ${lado}">${fundo ? `<rect x="${-o}" y="${-o}" width="${lado}" height="${lado}" fill="${fundo}"/>` : ''}${corpo}</svg>`;
  return sharp(Buffer.from(svg)).png().toFile(`assets/${nome}`);
};
const D = '#0B1F3A', W = '#FFFFFF';
await gerar('icon.png', 1024, 0.8, D, sim(D, W, false));
await gerar('android-icon-foreground.png', 1024, 0.62, null, sim(D, W, false));
await gerar('android-icon-background.png', 1024, 1, D, '');
await gerar('android-icon-monochrome.png', 1024, 0.62, null, sim(D, W, false).replace(/#FF6A1F|#18C7D8/g, W));
await gerar('favicon.png', 64, 1, null, sim(D, W, true));
