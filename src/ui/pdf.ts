import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'
import { molduraParaImpressaoWeb, molduraParaPreviaWeb } from '@/ui/molduraWeb'
import { abrirPrevia } from '@/ui/previaPdf'

/**
 * Entrega um documento em PDF. No celular, gera o arquivo, mostra a prévia e, ao tocar em Enviar, abre a folha de compartilhar (salvar, WhatsApp, imprimir).
 * Na web, abre a janela de impressão do navegador, de onde se salva como PDF (com `verAntes`, mostra o documento primeiro).
 */
type OpcoesDoPdf = {
  margemMm?: number
  /** Pede a página no tamanho A4 em pixels de tela (794 x 1123). Sem isso, o celular usa 595 x 842, e medidas em mm saem maiores do que o previsto. */
  larguraA4Real?: boolean
  /** Na web, mostra o documento com um botão de imprimir, em vez de abrir a impressão direto. */
  verAntes?: boolean
}

export async function entregarPdf(html: string, titulo: string, opcoes: OpcoesDoPdf = {}): Promise<void> {
  const margemMm = opcoes.margemMm ?? 20
  if (Platform.OS === 'web') {
    const janela = window.open('', '_blank')
    if (!janela) throw new Error('O navegador bloqueou a janela do documento. Libere os pop-ups deste site e tente de novo.')
    janela.document.write((opcoes.verAntes ? molduraParaPreviaWeb : molduraParaImpressaoWeb)(html, margemMm))
    janela.document.title = titulo
    janela.document.close()
    janela.focus()
    if (!opcoes.verAntes) {
      janela.print()
      return
    }
    janela.document.getElementById('imprimir')?.addEventListener('click', () => janela.print())
    janela.document.getElementById('fechar')?.addEventListener('click', () => janela.close())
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
