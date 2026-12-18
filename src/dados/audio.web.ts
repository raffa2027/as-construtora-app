import { garantirConteudo, guardarArquivo } from '@/dados/arquivos.web'
import type { ArquivoRevisao } from '@/domain/tipos'

function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader()
    leitor.onloadend = () => resolver(String(leitor.result))
    leitor.onerror = () => rejeitar(new Error('Não foi possível ler a gravação.'))
    leitor.readAsDataURL(blob)
  })
}

/** No navegador a gravação é um blob; o conteúdo vai para os dados do app, como os outros anexos. */
export async function guardarGravacao(uri: string, duracaoSegundos: number): Promise<ArquivoRevisao> {
  const blob = await (await fetch(uri)).blob()
  const mime = blob.type || 'audio/webm'
  const extensao = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm'
  const guardado = await guardarArquivo({ nomeArquivo: `audio-${Date.now()}.${extensao}`, mime, tamanho: blob.size, uri, base64: await blobParaBase64(blob) })
  return { ...guardado, duracaoSegundos }
}

export async function uriParaTocar(arquivo: ArquivoRevisao): Promise<string | null> {
  const conteudo = await garantirConteudo(arquivo)
  if (!conteudo) return null
  const bytes = Uint8Array.from(atob(conteudo), (letra) => letra.charCodeAt(0))
  return URL.createObjectURL(new Blob([bytes], { type: arquivo.mime }))
}
