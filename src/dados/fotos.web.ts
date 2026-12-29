import * as ImagePicker from 'expo-image-picker'
import { conteudoLocal, garantirConteudo } from '@/dados/arquivos.web'
import type { EscolhaDeFotos, OrigemDaFoto } from '@/dados/fotosComum'
import type { ArquivoRevisao } from '@/domain/tipos'
import { androidNoNavegador } from '@/ui/umBotaoDeFoto'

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

export async function escolherFotos(origem: OrigemDaFoto, _opcoes: { recortar?: boolean } = {}): Promise<EscolhaDeFotos> {
  // O navegador precisa abrir o seletor direto no toque. No iPhone o próprio seletor oferece a câmera; no Android é preciso pedi-la.
  const resultado = origem === 'camera' && androidNoNavegador
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true })
  if (resultado.canceled) return { fotos: [] }
  const fotos: ArquivoRevisao[] = []
  for (const [indice, item] of resultado.assets.entries()) fotos.push(await reduzir(item.uri, item.fileName ?? `foto-${indice + 1}`))
  return { fotos }
}

/** Endereço da foto se ela já está neste navegador; nulo se ainda precisa vir da nuvem. */
export function uriLocalDaFoto(foto: ArquivoRevisao): string | null {
  const conteudo = conteudoLocal(foto)
  if (conteudo) return `data:${foto.mime};base64,${conteudo}`
  // 'guardado:…' é um nome de arquivo de outro aparelho: aqui não existe, então a foto vem da nuvem.
  return /^(data:|blob:|https?:)/.test(foto.uri) ? foto.uri : null
}

/** Baixa a foto da nuvem e devolve o endereço. */
export async function baixarFoto(foto: ArquivoRevisao): Promise<string | null> {
  const conteudo = await garantirConteudo(foto)
  return conteudo ? `data:${foto.mime};base64,${conteudo}` : null
}
