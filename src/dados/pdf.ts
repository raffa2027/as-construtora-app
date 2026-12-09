import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'

/**
 * Gera o PDF do HTML e abre a folha de compartilhar do celular (salvar, enviar por WhatsApp, imprimir).
 * No navegador abre a janela de impressão, de onde se salva como PDF.
 */
export async function gerarPdf(html: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html })
    return
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 })
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { UTI: 'com.adobe.pdf', mimeType: 'application/pdf', dialogTitle: 'Orçamento' })
}
