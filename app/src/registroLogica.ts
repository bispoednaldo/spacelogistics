// Lógica pura da tela Registrar dia (sem React), para poder ser testada em Node.
// Regra do sistema: o mesmo motorista pode ter mais de uma rota por dia. Lançar um dia novo
// numa data que já tem registro ACRESCENTA as rotas novas às existentes.

export type RotaLeve = { i0?: number; [k: string]: any };
export type RegLeve = { data: string; mot: string; dia?: any };

// dia já gravado deste motorista nesta data (inclui envios ainda na fila), se houver
export const diaExistente = (registros: RegLeve[], mot: string, k: string | null) =>
  k ? registros.find((r) => r.data === k && r.mot === mot)?.dia : undefined;

/** Rotas antigas (com i0 = posição no registro, para o servidor casar o preço) + rotas novas (sem i0). */
export const mesclarRotas = <A extends RotaLeve, N extends RotaLeve>(antigas: A[], novas: N[]): (A | N)[] => [
  ...antigas.map((r, i0) => ({ ...r, i0 })),
  ...novas.map((r) => { const { i0: _x, ...resto } = r; return resto as N; }),
];

/** Trava síncrona contra duplo toque: vale mesmo antes de o estado do React atualizar. */
export const travaSalvar = () => {
  let em = false;
  return { entrar: () => (em ? false : (em = true)), sair: () => { em = false; }, get ativa() { return em; } };
};

/** Nome automático por posição: A, B, … Z, AA… (igual ao CALC.nomeAuto). */
export const nomeLetra = (i: number) => { let n = i, t = ''; do { t = String.fromCharCode(65 + (n % 26)) + t; n = Math.floor(n / 26) - 1; } while (n >= 0); return 'Rota ' + t; };
const chaveNome = (n: unknown) => String(n ?? '').trim().toLowerCase();

/** Como mesclarRotas, mas já com os nomes finais: rotas sem nome ganham a primeira letra livre,
 *  sem repetir nenhum nome existente nem nome digitado nas novas (inclusive os digitados "Rota X"). */
export function mesclarComNomes<A extends RotaLeve, N extends RotaLeve>(antigas: A[], novas: N[]): (A | N)[] {
  const usados = new Set<string>();
  const ant = antigas.map((r, i0) => { const nome = String(r.nome ?? '').trim() || nomeLetra(i0); usados.add(chaveNome(nome)); return { ...r, i0, nome }; });
  novas.forEach((r) => { if (chaveNome(r.nome)) usados.add(chaveNome(r.nome)); });
  let k = 0;
  const nov = novas.map((r) => {
    const { i0: _x, ...resto } = r;
    let nome = String(r.nome ?? '').trim();
    if (!nome) { while (usados.has(chaveNome(nomeLetra(k)))) k++; nome = nomeLetra(k); usados.add(chaveNome(nome)); }
    return { ...resto, nome } as unknown as N;
  });
  return [...ant, ...nov] as (A | N)[];
}

/** Versão do dia para o envio: a do envio ainda na fila (base dele) ou a do servidor; '0' se o dia não existe. */
export function versaoDoDia(pend: { path: string; v?: string }[], regs: { mot: string; data: string; v?: string }[], mot: string, k: string): string | undefined {
  const alvoKey = (path: string) => { const x = /^\/dias\/([^/]+)\/(\d{4}-\d\d-\d\d)(?:\?de=\d{4}-\d\d-\d\d)?$/.exec(path); return x ? `${x[1]}|${x[2]}` : ''; };
  const p = [...pend].reverse().find((x) => alvoKey(x.path) === `${mot}|${k}`);
  if (p) return p.v;
  const r = regs.find((x) => x.mot === mot && x.data === k);
  return r ? r.v : '0';
}
