import { type ArquivoEscolhido, type Visualizacao } from '@/dados/arquivosComum'
import { base64ParaBytes, bytesParaBase64 } from '@/domain/imagens'
import type { ArquivoRevisao } from '@/domain/tipos'
import { baixarBytes } from '@/nuvem/armazenamento'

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

/** No navegador, o que veio da nuvem fica só na memória desta aba. */
const memoria = new Map<string, string>()

export function lembrarEnviado(caminho: string, bytes: Uint8Array): void {
  memoria.set(caminho, bytesParaBase64(bytes))
}

/** Conteúdo em base64 se já está neste navegador; nulo se ainda precisa vir da nuvem. */
export function conteudoLocal(arquivo: ArquivoRevisao): string | null {
  return arquivo.conteudoBase64 ?? (arquivo.caminhoRemoto ? memoria.get(arquivo.caminhoRemoto) ?? null : null)
}

/** Usa o conteúdo local; se não houver, baixa da nuvem uma vez. */
export async function garantirConteudo(arquivo: ArquivoRevisao): Promise<string | null> {
  const local = conteudoLocal(arquivo)
  if (local) return local
  if (!arquivo.caminhoRemoto) return null
  const bytes = await baixarBytes(arquivo.caminhoRemoto)
  if (!bytes) return null
  lembrarEnviado(arquivo.caminhoRemoto, bytes)
  return memoria.get(arquivo.caminhoRemoto) ?? null
}

export function arquivoPodeSerAberto(arquivo: ArquivoRevisao): boolean {
  return Boolean(conteudoLocal(arquivo) || arquivo.caminhoRemoto)
}

export async function lerBytesLocais(arquivo: ArquivoRevisao): Promise<Uint8Array | null> {
  const conteudo = conteudoLocal(arquivo)
  return conteudo ? base64ParaBytes(conteudo) : null
}

async function paraArquivo(arquivo: ArquivoRevisao): Promise<globalThis.File | null> {
  const conteudo = await garantirConteudo(arquivo)
  if (!conteudo) return null
  const bytes = Uint8Array.from(atob(conteudo), (letra) => letra.charCodeAt(0))
  return new globalThis.File([bytes], arquivo.nomeArquivo, { type: arquivo.mime })
}

function baixar(conteudo: globalThis.File) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(conteudo)
  link.download = conteudo.name
  link.click()
}

export async function visualizarArquivo(arquivo: ArquivoRevisao): Promise<Visualizacao> {
  const conteudo = await paraArquivo(arquivo)
  if (!conteudo) return { tipo: 'indisponivel' }
  const imagem = arquivo.mime.startsWith('image/')
  if (imagem || arquivo.mime === 'application/pdf') return { tipo: 'tela', uri: URL.createObjectURL(conteudo), imagem }
  baixar(conteudo)
  return { tipo: 'externo', mensagem: 'O arquivo foi baixado pelo navegador.' }
}

export async function enviarArquivo(arquivo: ArquivoRevisao): Promise<string | null> {
  const conteudo = await paraArquivo(arquivo)
  if (!conteudo) return 'O conteúdo deste arquivo não está guardado neste navegador.'
  if (navigator.canShare?.({ files: [conteudo] })) {
    await navigator.share({ files: [conteudo], title: arquivo.nomeArquivo })
    return null
  }
  baixar(conteudo)
  return 'Este navegador não envia direto. O arquivo foi baixado: anexe-o na conversa do WhatsApp Web.'
}
