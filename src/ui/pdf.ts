import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'
import { mostrarPreviaNaPagina } from '@/ui/molduraWeb'
import { abrirPrevia } from '@/ui/previaPdf'

/**
 * Entrega um documento em PDF. No celular, gera o arquivo, mostra a prévia e, ao tocar em Enviar, abre a folha de compartilhar (salvar, WhatsApp, imprimir).
 * Na web, mostra o documento na própria página, com o botão de imprimir ou salvar em PDF.
 */
type OpcoesDoPdf = {
  margemMm?: number
  /** Pede a página no tamanho A4 em pixels de tela (794 x 1123). Sem isso, o celular usa 595 x 842, e medidas em mm saem maiores do que o previsto. */
  larguraA4Real?: boolean
}

export async function entregarPdf(html: string, titulo: string, opcoes: OpcoesDoPdf = {}): Promise<void> {
  const margemMm = opcoes.margemMm ?? 20
  if (Platform.OS === 'web') {
    mostrarPreviaNaPagina(html, titulo, margemMm)
    return
  }
  const ponto = opcoes.larguraA4Real ? 3.7795 : 2.835
  const margem = margemMm * ponto
  const { uri } = await Print.printToFileAsync({ html, width: opcoes.larguraA4Real ? 794 : 595, height: opcoes.larguraA4Real ? 1123 : 842, margins: { top: margem, right: margem, bottom: margem, left: margem } })
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.')
  const enviar = () => Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: titulo })
  // Primeiro mostra o documento; só envia quando a pessoa tocar em Enviar.
  abrirPrevia({ uri, html, titulo, aoEnviar: enviar })
}
