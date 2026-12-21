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
