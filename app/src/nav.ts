import { createContext, useContext } from 'react';
export type Rota = {
  tela: 'inicio' | 'dias' | 'registro' | 'metas' | 'relatorios' | 'motorista' | 'empresas' | 'empresa' | 'usuario' | 'mais' | 'config' | 'conta' | 'quinzena' | 'desempenho' | 'pendencias' | 'alertas';
  id?: string; data?: string; mot?: string;
  pagar?: boolean; // Fechamento da quinzena já com "Pagar vários" aberto
  rota?: { data: string; ini: string; fim: string }; // Registro aberto por "Encerrar rota" / "Lançar pacotes"
};
export const Nav = createContext<{ ir: (r: Rota) => void; aba: (t: Rota['tela']) => void; voltar: () => void }>(null as any);
export const useNav = () => useContext(Nav);
