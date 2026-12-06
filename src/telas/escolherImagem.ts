import * as DocumentPicker from 'expo-document-picker'
import { File as ArquivoExpo } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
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

/** Abre a câmera para uma foto quadrada (foto de perfil). Devolve null se cancelar; `erro` se a câmera estiver bloqueada. */
export async function tirarFotoDePerfil(): Promise<{ foto: { nomeArquivo: string; mime: string; base64: string; tamanho: number } | null; erro?: string }> {
  const permissao = await ImagePicker.requestCameraPermissionsAsync()
  if (!permissao.granted) return { foto: null, erro: 'A câmera está bloqueada. Libere nos ajustes do celular.' }
  const resultado = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.4, base64: true })
  if (resultado.canceled) return { foto: null }
  const asset = resultado.assets[0]
  if (!asset?.base64) return { foto: null, erro: 'Não foi possível ler a foto. Tente de novo.' }
  return { foto: { nomeArquivo: asset.fileName ?? 'perfil.jpg', mime: 'image/jpeg', base64: asset.base64, tamanho: asset.fileSize ?? Math.floor(asset.base64.length * 0.75) } }
}
