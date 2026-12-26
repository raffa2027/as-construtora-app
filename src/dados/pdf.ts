import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform, Share } from 'react-native'
import { mostrarPreviaNaPagina } from '@/ui/molduraWeb'
import { abrirPrevia } from '@/ui/previaPdf'

/**
 * No navegador, `Print.printAsync` imprime a página inteira do aplicativo e ignora o HTML. Aqui o HTML vai para um quadro invisível
 * e só ele é impresso; da janela de impressão se salva como PDF.
 */
async function imprimirNoNavegador(html: string): Promise<void> {
  const quadro = document.createElement('iframe')
  quadro.setAttribute('aria-hidden', 'true')
  quadro.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(quadro)
  const janela = quadro.contentWindow
  const documento = quadro.contentDocument
  if (!janela || !documento) {
    quadro.remove()
    throw new Error('Não foi possível preparar a impressão.')
  }
  documento.open()
  documento.write(html)
  documento.close()
  // Dá um instante para as imagens (o logotipo) carregarem antes de abrir a impressão.
  await new Promise((continuar) => setTimeout(continuar, 400))
  janela.focus()
  janela.print()
  setTimeout(() => quadro.remove(), 60_000)
}

/**
 * Gera o PDF do HTML, mostra a prévia e, ao tocar em Enviar, abre a folha de compartilhar do celular (salvar, enviar por WhatsApp, imprimir).
 * No navegador abre a janela de impressão, de onde se salva como PDF (com `verAntes`, mostra o documento primeiro).
 */
export async function gerarPdf(html: string, titulo = 'Documento', opcoes: { verAntes?: boolean } = {}): Promise<void> {
  if (Platform.OS === 'web') {
    if (opcoes.verAntes) {
      mostrarPreviaNaPagina(html, titulo, 14)
      return
    }
    await imprimirNoNavegador(html)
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
