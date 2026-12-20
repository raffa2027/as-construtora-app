import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'
import { molduraParaImpressaoWeb } from '@/ui/molduraWeb'

/**
 * Entrega um documento em PDF. No celular, gera o arquivo e abre a folha de compartilhar (salvar, WhatsApp, imprimir).
 * Na web, abre a janela de impressão do navegador, de onde se salva como PDF.
 */
export async function entregarPdf(html: string, titulo: string, margemMm = 20): Promise<void> {
  if (Platform.OS === 'web') {
    const janela = window.open('', '_blank')
    if (!janela) throw new Error('O navegador bloqueou a janela do documento. Libere os pop-ups deste site e tente de novo.')
    janela.document.write(molduraParaImpressaoWeb(html, margemMm))
    janela.document.title = titulo
    janela.document.close()
    janela.focus()
    janela.print()
    return
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842, margins: { top: margemMm * 2.835, right: margemMm * 2.835, bottom: margemMm * 2.835, left: margemMm * 2.835 } })
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.')
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: titulo })
}
