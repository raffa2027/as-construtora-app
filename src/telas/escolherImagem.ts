import * as DocumentPicker from 'expo-document-picker'
import { File as ArquivoExpo } from 'expo-file-system'
import { bytesParaBase64 } from '@/domain/imagens'

async function lerBytes(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (asset.base64) return asset.base64
  if (asset.file) {
    const buffer = await asset.file.arrayBuffer()
    return bytesParaBase64(new Uint8Array(buffer))
  }
  if (asset.uri.startsWith('blob:') || asset.uri.startsWith('data:')) {
    const resposta = await fetch(asset.uri)
    const buffer = await resposta.arrayBuffer()
    return bytesParaBase64(new Uint8Array(buffer))
  }
  return new ArquivoExpo(asset.uri).base64()
}

export async function escolherImagem(tipos: string[]): Promise<{ nomeArquivo: string; mime: string; base64: string; tamanho: number } | null> {
  const resultado = await DocumentPicker.getDocumentAsync({ type: tipos, copyToCacheDirectory: true, base64: true })
  if (resultado.canceled) return null
  const asset = resultado.assets[0]
  if (!asset) return null
  const base64 = await lerBytes(asset)
  return { nomeArquivo: asset.name, mime: asset.mimeType || asset.file?.type || '', base64, tamanho: asset.size ?? asset.file?.size ?? 0 }
}
