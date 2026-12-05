import { type ArquivoEscolhido, type Visualizacao } from '@/dados/arquivosComum'
import type { ArquivoRevisao } from '@/domain/tipos'

/** No navegador o conteúdo fica nos dados do app, por isso há limite de cerca de 1 MB. */
export async function guardarArquivo(escolhido: ArquivoEscolhido): Promise<ArquivoRevisao> {
  const conteudo = escolhido.base64?.replace(/^data:[^,]*,/, '') ?? null
  return {
    nomeArquivo: escolhido.nomeArquivo,
    mime: escolhido.mime,
    tamanho: escolhido.tamanho,
    uri: escolhido.uri,
    conteudoBase64: conteudo && conteudo.length <= 1_500_000 ? conteudo : null,
  }
}

export function arquivoPodeSerAberto(arquivo: ArquivoRevisao): boolean {
  return Boolean(arquivo.conteudoBase64)
}

function paraArquivo(arquivo: ArquivoRevisao): globalThis.File | null {
  if (!arquivo.conteudoBase64) return null
  const bytes = Uint8Array.from(atob(arquivo.conteudoBase64), (letra) => letra.charCodeAt(0))
  return new globalThis.File([bytes], arquivo.nomeArquivo, { type: arquivo.mime })
}

function baixar(conteudo: globalThis.File) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(conteudo)
  link.download = conteudo.name
  link.click()
}

export async function visualizarArquivo(arquivo: ArquivoRevisao): Promise<Visualizacao> {
  const conteudo = paraArquivo(arquivo)
  if (!conteudo) return { tipo: 'indisponivel' }
  const imagem = arquivo.mime.startsWith('image/')
  if (imagem || arquivo.mime === 'application/pdf') return { tipo: 'tela', uri: URL.createObjectURL(conteudo), imagem }
  baixar(conteudo)
  return { tipo: 'externo', mensagem: 'O arquivo foi baixado pelo navegador.' }
}

export async function enviarArquivo(arquivo: ArquivoRevisao): Promise<string | null> {
  const conteudo = paraArquivo(arquivo)
  if (!conteudo) return 'O conteúdo deste arquivo não está guardado neste navegador.'
  if (navigator.canShare?.({ files: [conteudo] })) {
    await navigator.share({ files: [conteudo], title: arquivo.nomeArquivo })
    return null
  }
  baixar(conteudo)
  return 'Este navegador não envia direto. O arquivo foi baixado: anexe-o na conversa do WhatsApp Web.'
}
