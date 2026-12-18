import { File } from 'expo-file-system'
import { garantirArquivoLocal, guardarArquivo } from '@/dados/arquivos'
import type { ArquivoRevisao } from '@/domain/tipos'

/** Guarda a gravação (que o gravador deixa na pasta temporária) na pasta do app, como qualquer anexo. */
export async function guardarGravacao(uri: string, duracaoSegundos: number): Promise<ArquivoRevisao> {
  const guardado = await guardarArquivo({ nomeArquivo: `audio-${Date.now()}.m4a`, mime: 'audio/mp4', tamanho: new File(uri).size, uri, base64: null })
  return { ...guardado, duracaoSegundos }
}

/** Endereço para tocar: a cópia deste aparelho, ou a baixada da nuvem uma vez. Nulo se não houver. */
export async function uriParaTocar(arquivo: ArquivoRevisao): Promise<string | null> {
  return (await garantirArquivoLocal(arquivo))?.uri ?? null
}
