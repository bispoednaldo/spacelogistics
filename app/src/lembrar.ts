import { useState, useSyncExternalStore } from 'react';

// formulário com alterações não salvas: quem navega pergunta antes de descartar
export const sujo = { v: false };
// filtros e abas continuam como estavam ao voltar de uma tela; zerados ao sair da conta
const memoria = new Map<string, unknown>();
export const esquecer = () => { memoria.clear(); sujo.v = false; };
export function useLembrado<T>(chave: string, inicial: T) {
  const [v, setV] = useState<T>(() => (memoria.has(chave) ? (memoria.get(chave) as T) : inicial));
  return [v, (n: T) => { memoria.set(chave, n); setV(n); }] as const;
}

// tela em foco: o aviso de atualização some nas telas de formulário (ninguém é interrompido no meio de um lançamento)
let telaV = '';
const ouv = new Set<() => void>();
export const definirTela = (t: string) => { if (t !== telaV) { telaV = t; ouv.forEach((f) => f()); } };
export const useTelaAtual = () => useSyncExternalStore((f) => { ouv.add(f); return () => { ouv.delete(f); }; }, () => telaV);
