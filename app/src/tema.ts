import { createContext, useContext } from 'react';
import type { Tema } from './theme';
export const TemaCtx = createContext<{ tema: Tema; mudar: (t: Tema) => void }>({ tema: 'auto', mudar: () => {} });
export const useTema = () => useContext(TemaCtx);
