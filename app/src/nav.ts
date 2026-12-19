import { createContext, useContext } from 'react';
export type Rota = {
  tela: 'inicio' | 'dias' | 'registro' | 'metas' | 'relatorios' | 'motorista' | 'empresas' | 'empresa' | 'usuario' | 'mais' | 'config' | 'conta' | 'quinzena';
  id?: string; data?: string; mot?: string;
};
export const Nav = createContext<{ ir: (r: Rota) => void; aba: (t: Rota['tela']) => void; voltar: () => void }>(null as any);
export const useNav = () => useContext(Nav);
