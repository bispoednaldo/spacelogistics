import { Appearance } from 'react-native';

// Mesmos tokens da versão web (web/public/app.css). O tema segue o aparelho ou a escolha em Conta.
const marca = { deep: '#0B1F3A', cyan: '#18C7D8', orange: '#FF6A1F', acao: '#C94509', white: '#FFFFFF', onDark: '#C5D0E4', blue: '#1650E0',
  // etapas da meta sobre o destaque escuro: iguais nos dois temas
  metaH1: '#FF6B6E', metaH2: '#F2C94C', metaH3: '#7FA6FF', metaH4: '#35C476' };
const claro = {
  bg: '#F2F5FA', card: '#FFFFFF', tx: '#0B1F3A', graphite: '#1E2430', mut: '#4E5A70', line: '#CFD8E8', ctl: '#7B89A6', btn: '#1650E0', hero: '#0B1F3A', act: '#1650E0',
  ok: '#12A150', okText: '#0C7A3D', warn: '#F2B200', warnBg: '#FFF8E6', err: '#E5383B', errText: '#B3202A', track: '#DFE5F0', seg: '#E6ECF6', okBg: '#E3F5EA', errBg: '#FDEBEC', warnText: '#7A5800',
  meta1: '#E5383B', meta2: '#F2B200', meta3: '#1650E0', meta4: '#12A150', heroTrack: '#23395C', // etapas da meta do motorista (CALC.faixaMeta)
};
const noturno: typeof claro = {
  bg: '#061020', card: '#122647', tx: '#F2F5FA', graphite: '#F2F5FA', mut: '#B4C0D6', line: '#2C4470', ctl: '#6A82AE', btn: '#2F66F0', hero: '#1A3A6C', act: '#7FA6FF',
  ok: '#35C476', okText: '#35C476', warn: '#F2C94C', warnBg: '#3A2E0B', err: '#FF8A8C', errText: '#FF8A8C', track: '#2C4470', seg: '#1C335C', okBg: '#0F3A2E', errBg: '#3A2440', warnText: '#F2C94C',
  meta1: '#FF6B6E', meta2: '#F2C94C', meta3: '#7FA6FF', meta4: '#35C476', heroTrack: '#0B1F3A',
};
export type Tema = 'claro' | 'escuro' | 'auto';
const ehEscuro = (t: Tema) => (t === 'auto' ? Appearance.getColorScheme() === 'dark' : t === 'escuro');
export let escuro = ehEscuro('auto');
export const C = { ...marca, ...(escuro ? noturno : claro) };
// C é alterado no lugar; a raiz é remontada para as telas relerem as cores
export function aplicarTema(t: Tema) { escuro = ehEscuro(t); Object.assign(C, escuro ? noturno : claro); }
// Escala de espaçamento, a mesma da web (--s1 a --s5)
export const E = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24 };
export const F = {
  h: 'SpaceGrotesk_700Bold', hm: 'SpaceGrotesk_500Medium', t: 'Inter_400Regular', tm: 'Inter_500Medium', tb: 'Inter_600SemiBold', m: 'IBMPlexMono_500Medium',
};
