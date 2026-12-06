import { Directory, File, Paths } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { guardarArquivo } from '@/dados/arquivos'
import type { EscolhaDeFotos, OrigemDaFoto } from '@/dados/fotosComum'
import type { ArquivoRevisao } from '@/domain/tipos'

const OPCOES: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5 }

/** Tira uma foto ou escolhe da galeria, e copia para a pasta do app. */
export async function escolherFotos(origem: OrigemDaFoto): Promise<EscolhaDeFotos> {
  if (origem === 'camera') {
    const permissao = await ImagePicker.requestCameraPermissionsAsync()
    if (!permissao.granted) return { fotos: [], erro: 'A câmera está bloqueada. Libere nos ajustes do celular.' }
  }
  const resultado = origem === 'camera'
    ? await ImagePicker.launchCameraAsync(OPCOES)
    : await ImagePicker.launchImageLibraryAsync({ ...OPCOES, allowsMultipleSelection: true })
  if (resultado.canceled) return { fotos: [] }
  const fotos: ArquivoRevisao[] = []
  for (const [indice, item] of resultado.assets.entries()) {
    const mime = item.mimeType ?? 'image/jpeg'
    const extensao = mime.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg'
    fotos.push(await guardarArquivo({ nomeArquivo: item.fileName ?? `foto-${indice + 1}.${extensao}`, mime, tamanho: item.fileSize ?? null, uri: item.uri, base64: null }))
  }
  return { fotos }
}

export function uriDaFoto(foto: ArquivoRevisao): string {
  if (!foto.uri.startsWith('guardado:')) return foto.uri
  return new File(new Directory(Paths.document, 'documentos'), foto.uri.slice('guardado:'.length)).uri
}
