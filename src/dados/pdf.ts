import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform, Share } from 'react-native'
import { mostrarPreviaNaPagina } from '@/ui/molduraWeb'
import { abrirPrevia } from '@/ui/previaPdf'

/**
 * Gera o PDF do HTML, mostra a prévia e, ao tocar em Enviar, abre a folha de compartilhar do celular (salvar, enviar por WhatsApp, imprimir).
 * No navegador mostra o documento na própria página. `Print.printAsync` não serve lá: imprime a tela do app e ignora o HTML.
 */
export async function gerarPdf(html: string, titulo = 'Documento'): Promise<void> {
  if (Platform.OS === 'web') {
    mostrarPreviaNaPagina(html, titulo, 14)
    return
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842, margins: { top: 40, bottom: 40, left: 24, right: 24 } })
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.')
  // Primeiro mostra o documento; só envia quando a pessoa tocar em Enviar.
  abrirPrevia({ uri, html, titulo, aoEnviar: () => Sharing.shareAsync(uri, { UTI: 'com.adobe.pdf', mimeType: 'application/pdf', dialogTitle: titulo }) })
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
