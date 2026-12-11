import * as ImagePicker from 'expo-image-picker'
import { arquivoLocal, garantirArquivoLocal, guardarArquivo } from '@/dados/arquivos'
import type { EscolhaDeFotos, OrigemDaFoto } from '@/dados/fotosComum'
import type { ArquivoRevisao } from '@/domain/tipos'

const OPCOES: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5 }
/** Para documentos: o celular abre o recorte para enquadrar só o papel, e a qualidade é maior para o texto ficar legível. */
const OPCOES_DE_DOCUMENTO: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsEditing: true }

/** Tira uma foto ou escolhe da galeria, e copia para a pasta do app. */
export async function escolherFotos(origem: OrigemDaFoto, opcoes: { recortar?: boolean } = {}): Promise<EscolhaDeFotos> {
  if (origem === 'camera') {
    const permissao = await ImagePicker.requestCameraPermissionsAsync()
    if (!permissao.granted) return { fotos: [], erro: 'A câmera está bloqueada. Libere nos ajustes do celular.' }
  }
  const resultado = opcoes.recortar
    ? (origem === 'camera' ? await ImagePicker.launchCameraAsync(OPCOES_DE_DOCUMENTO) : await ImagePicker.launchImageLibraryAsync(OPCOES_DE_DOCUMENTO))
    : origem === 'camera'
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

/** Endereço da foto se ela já está neste aparelho; nulo se ainda precisa vir da nuvem. */
export function uriLocalDaFoto(foto: ArquivoRevisao): string | null {
  const local = arquivoLocal(foto)
  if (local) return local.uri
  return foto.uri && !foto.uri.startsWith('guardado:') ? foto.uri : null
}

/** Baixa a foto da nuvem para o aparelho e devolve o endereço. */
export async function baixarFoto(foto: ArquivoRevisao): Promise<string | null> {
  return (await garantirArquivoLocal(foto))?.uri ?? null
}
