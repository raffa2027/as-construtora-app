import * as ImagePicker from 'expo-image-picker'
import type { EscolhaDeFotos, OrigemDaFoto } from '@/dados/fotosComum'
import type { ArquivoRevisao } from '@/domain/tipos'

const LADO_MAXIMO = 1280

/** No navegador a foto fica nos dados do app, então é reduzida antes de guardar. */
async function reduzir(uri: string, nome: string): Promise<ArquivoRevisao> {
  const imagem = new window.Image()
  imagem.src = uri
  await imagem.decode()
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height))
  const tela = document.createElement('canvas')
  tela.width = Math.round(imagem.width * escala)
  tela.height = Math.round(imagem.height * escala)
  tela.getContext('2d')!.drawImage(imagem, 0, 0, tela.width, tela.height)
  const conteudo = tela.toDataURL('image/jpeg', 0.6).replace(/^data:[^,]*,/, '')
  return { nomeArquivo: nome.replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', tamanho: Math.round((conteudo.length * 3) / 4), uri: '', conteudoBase64: conteudo }
}

export async function escolherFotos(_origem: OrigemDaFoto): Promise<EscolhaDeFotos> {
  // O navegador precisa abrir o seletor direto no toque; a câmera é oferecida pelo próprio seletor do celular.
  const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true })
  if (resultado.canceled) return { fotos: [] }
  const fotos: ArquivoRevisao[] = []
  for (const [indice, item] of resultado.assets.entries()) fotos.push(await reduzir(item.uri, item.fileName ?? `foto-${indice + 1}`))
  return { fotos }
}

export function uriDaFoto(foto: ArquivoRevisao): string {
  return foto.conteudoBase64 ? `data:${foto.mime};base64,${foto.conteudoBase64}` : foto.uri
}
