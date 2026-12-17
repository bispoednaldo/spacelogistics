import { Appearance } from 'react-native';

// Mesmos tokens da versão web (web/public/app.css). O tema segue o aparelho, lido na abertura do app.
export const escuro = Appearance.getColorScheme() === 'dark';
const marca = { deep: '#0B1F3A', cyan: '#18C7D8', orange: '#FF6A1F', white: '#FFFFFF', onDark: '#C5D0E4', blue: '#1650E0' };
const claro = {
  bg: '#F2F5FA', card: '#FFFFFF', tx: '#0B1F3A', graphite: '#1E2430', mut: '#4E5A70', line: '#CFD8E8', ctl: '#7B89A6', btn: '#1650E0', hero: '#0B1F3A', act: '#1650E0',
  ok: '#12A150', okText: '#0C7A3D', warn: '#F2B200', warnBg: '#FFF8E6', err: '#E5383B', errText: '#B3202A', track: '#DFE5F0',
};
const noturno: typeof claro = {
  bg: '#061020', card: '#122647', tx: '#F2F5FA', graphite: '#F2F5FA', mut: '#B4C0D6', line: '#2C4470', ctl: '#6A82AE', btn: '#2F66F0', hero: '#1A3A6C', act: '#7FA6FF',
  ok: '#35C476', okText: '#35C476', warn: '#F2C94C', warnBg: '#3A2E0B', err: '#FF8A8C', errText: '#FF8A8C', track: '#2C4470',
};
export const C = { ...marca, ...(escuro ? noturno : claro) };
// Escala de espaçamento, a mesma da web (--s1 a --s5)
export const E = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24 };
export const F = {
  h: 'SpaceGrotesk_700Bold', hm: 'SpaceGrotesk_500Medium', t: 'Inter_400Regular', tm: 'Inter_500Medium', tb: 'Inter_600SemiBold', m: 'IBMPlexMono_500Medium',
};
