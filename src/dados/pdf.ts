import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform, Share } from 'react-native'

/**
 * Gera o PDF do HTML e abre a folha de compartilhar do celular (salvar, enviar por WhatsApp, imprimir).
 * No navegador abre a janela de impressão, de onde se salva como PDF.
 */
export async function gerarPdf(html: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html })
    return
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842, margins: { top: 40, bottom: 40, left: 24, right: 24 } })
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { UTI: 'com.adobe.pdf', mimeType: 'application/pdf', dialogTitle: 'Orçamento' })
}

/** Abre a folha de compartilhar com o texto, para mandar por WhatsApp, e-mail ou outro app. No navegador copia para a área de transferência. */
export async function compartilharTexto(texto: string): Promise<'enviado' | 'copiado'> {
  if (Platform.OS === 'web') {
    await navigator.clipboard.writeText(texto)
    return 'copiado'
  }
  await Share.share({ message: texto })
  return 'enviado'
}
