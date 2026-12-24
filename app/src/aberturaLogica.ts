// Animação de abertura, só a geometria e o tempo (sem React), para poder ser testada em Node.
// O "S" do logo é uma rota: o foguete sai da base, percorre o S e entrega no ponto laranja.
// Tudo sai de um único valor de 0 a 1 e usa só posição, giro, escala e opacidade: roda fora do JavaScript,
// então não engasga enquanto o app carrega.

export const CICLO = 2000; // ms de uma volta
export const T = { parte: 0.05, rota: 0.14, chega: 0.62, some: 0.66, volta: 0.7, pronto: 0.8 } as const;
// a primeira entrega sempre termina; depois disso o app abre assim que estiver pronto
export const MINIMO = Math.round(CICLO * 0.66);

export const BASE = { x: 32, y: 68, giro: 45 }, PINO = { x: 76.2, y: 27 }; // posições do logo, em 100 x 100
const TAN8 = Math.tan((8 * Math.PI) / 180), R = 10.5;
const inclina = (x: number, y: number) => ({ x: 7 + x - TAN8 * y, y }); // translate(7 0) skewX(-8) do símbolo

// trechos do S, da base (embaixo, à esquerda) ao pino (em cima, à direita)
const RETA1 = 25, ARCO = Math.PI * R, RETA2 = 18, RETA3 = 30;
export const TOTAL = RETA1 + ARCO + RETA2 + ARCO + RETA3;
export type Ponto = { x: number; y: number; giro: number; faixa: 0 | 1 | 2 };
/** Ponto da rota a uma distância `d` da base. `giro`: 0 = para cima, 90 = direita. `faixa`: 0 embaixo, 1 meio, 2 em cima. */
export function ponto(d: number): Ponto {
  let r = Math.max(0, Math.min(TOTAL, d));
  if (r <= RETA1) return { ...inclina(34 + r, 71), giro: 90, faixa: 0 };
  r -= RETA1;
  if (r <= ARCO) { const a = r / R; return { ...inclina(59 + R * Math.sin(a), 60.5 + R * Math.cos(a)), giro: 90 - (a * 180) / Math.PI, faixa: a <= Math.PI / 2 ? 0 : 1 }; }
  r -= ARCO;
  if (r <= RETA2) return { ...inclina(59 - r, 50), giro: -90, faixa: 1 };
  r -= RETA2;
  if (r <= ARCO) { const a = r / R; return { ...inclina(41 - R * Math.sin(a), 39.5 + R * Math.cos(a)), giro: -90 + (a * 180) / Math.PI, faixa: a <= Math.PI / 2 ? 1 : 2 }; }
  r -= ARCO;
  return { ...inclina(41 + r, 29), giro: 90, faixa: 2 };
}

const suave = (s: number) => (s < 0.5 ? 2 * s * s : 1 - (2 - 2 * s) ** 2 / 2);
const N = 40;
const voo = Array.from({ length: N + 1 }, (_, i) => ({ t: T.rota + ((T.chega - T.rota) * i) / N, p: ponto(TOTAL * suave(i / N)) }));

export type Curva = { inputRange: number[]; outputRange: number[] };
const curva = (L: [number, number][]): Curva => ({ inputRange: L.map((x) => x[0]), outputRange: L.map((x) => x[1]) });

export const foguete = {
  x: curva([[0, BASE.x], [T.parte, BASE.x], ...voo.map((v) => [v.t, v.p.x] as [number, number]), [T.some, PINO.x], [T.some + 0.01, PINO.x], [T.volta - 0.01, BASE.x], [1, BASE.x]]),
  y: curva([[0, BASE.y], [T.parte, BASE.y], ...voo.map((v) => [v.t, v.p.y] as [number, number]), [T.some, PINO.y], [T.some + 0.01, PINO.y], [T.volta - 0.01, BASE.y], [1, BASE.y]]),
  giro: curva([[0, BASE.giro], [T.parte, BASE.giro], ...voo.map((v) => [v.t, v.p.giro] as [number, number]), [T.some, 50], [T.some + 0.01, 50], [T.volta - 0.01, BASE.giro], [1, BASE.giro]]),
  escala: curva([[0, 1], [T.parte, 1], [T.rota, 0.78], [T.chega, 0.78], [T.some, 0], [T.volta, 0], [T.pronto - 0.02, 1.1], [T.pronto + 0.02, 1], [1, 1]]),
};
/** Frente da luz em cada faixa do S (em x): 0 e 2 acendem da esquerda para a direita, 1 da direita para a esquerda. */
export const luz = ([0, 1, 2] as const).map((f) => {
  const apagada = f === 1 ? 100 : 0, acesa = f === 1 ? 0 : 100, L: [number, number][] = [[0, apagada]];
  const dentro = voo.filter((v) => v.p.faixa === f);
  L.push([Math.max(0, dentro[0].t - 0.001), apagada]);
  dentro.forEach((v) => L.push([v.t, v.p.x]));
  L.push([Math.min(T.chega, dentro[dentro.length - 1].t + (T.chega - T.rota) / N) + (f === 2 ? 0.01 : 0), acesa], [1, acesa]);
  return curva(L);
});
/** S inteiro aceso: no começo (igual à tela de abertura do Android) e depois da entrega. */
export const cheio = curva([[0, 1], [T.parte, 1], [T.rota - 0.01, 0], [T.chega + 0.01, 0], [T.chega + 0.02, 1], [1, 1]]);
export const pino = curva([[0, 1], [T.chega, 1], [T.chega + 0.06, 1.32], [T.pronto - 0.02, 1], [1, 1]]);
export const onda = {
  escala: curva([[0, 1], [T.chega + 0.02, 1], [T.pronto + 0.04, 2.5], [1, 2.5]]),
  opaca: curva([[0, 0], [T.chega + 0.015, 0], [T.chega + 0.02, 0.7], [T.pronto + 0.04, 0], [1, 0]]),
};
