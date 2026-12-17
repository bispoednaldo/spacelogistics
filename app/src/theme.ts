import { Appearance } from 'react-native';

// Mesmos tokens da versão web (web/public/app.css). O tema segue o aparelho, lido na abertura do app.
export const escuro = Appearance.getColorScheme() === 'dark';
const marca = { deep: '#0B1F3A', cyan: '#18C7D8', orange: '#FF6A1F', white: '#FFFFFF', onDark: '#C5D0E4', blue: '#1650E0' };
const claro = {
  bg: '#F2F5FA', card: '#FFFFFF', tx: '#0B1F3A', graphite: '#1E2430', mut: '#56627A', line: '#D9E0EC', hero: '#0B1F3A', act: '#1650E0',
  ok: '#12A150', okText: '#0C7A3D', warn: '#F2B200', warnBg: '#FFF8E6', err: '#E5383B', errText: '#B3202A', track: '#E4E9F2',
};
const noturno: typeof claro = {
  bg: '#08162B', card: '#0F2442', tx: '#F2F5FA', graphite: '#F2F5FA', mut: '#A9B6CC', line: '#23395C', hero: '#132C52', act: '#7FA6FF',
  ok: '#35C476', okText: '#35C476', warn: '#F2C94C', warnBg: '#3A2E0B', err: '#FF8A8C', errText: '#FF8A8C', track: '#23395C',
};
export const C = { ...marca, ...(escuro ? noturno : claro) };
export const F = {
  h: 'SpaceGrotesk_700Bold', hm: 'SpaceGrotesk_500Medium', t: 'Inter_400Regular', tm: 'Inter_500Medium', tb: 'Inter_600SemiBold', m: 'IBMPlexMono_500Medium',
};
