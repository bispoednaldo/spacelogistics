import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { avisar } from './store';

// falha ao gerar ou compartilhar precisa aparecer para quem tocou no botão
const comAviso = <A extends unknown[]>(f: (...a: A) => Promise<void>) => (...a: A) =>
  f(...a).catch(() => avisar('Não foi possível exportar', 'Tente de novo.'));

async function texto(nome: string, conteudo: string, mimeType: string) {
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conteudo], { type: mimeType })); a.download = nome; a.click();
    return;
  }
  const f = new File(Paths.cache, nome);
  f.create({ overwrite: true });
  await f.write(conteudo);
  await Sharing.shareAsync(f.uri, { mimeType, dialogTitle: nome });
}
async function pdf(html: string) {
  if (Platform.OS === 'web') return void (await Print.printAsync({ html }));
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
async function binario(nome: string, dados: Uint8Array, mimeType: string) {
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dados as BlobPart], { type: mimeType })); a.download = nome; a.click();
    return;
  }
  const f = new File(Paths.cache, nome);
  f.create({ overwrite: true });
  f.write(dados);
  await Sharing.shareAsync(f.uri, { mimeType, dialogTitle: nome });
}
export const compartilharBinario = comAviso(binario);
export const compartilharTexto = comAviso(texto);
export const compartilharPdf = comAviso(pdf);
