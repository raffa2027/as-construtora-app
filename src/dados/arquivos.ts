import { File, Directory, Paths } from 'expo-file-system'
import * as IntentLauncher from 'expo-intent-launcher'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'
import { nomeSeguro, type ArquivoEscolhido, type Visualizacao } from '@/dados/arquivosComum'
import type { ArquivoRevisao } from '@/domain/tipos'

/** Só o nome é guardado: no iPhone o caminho da pasta do app muda entre atualizações. */
const PREFIXO = 'guardado:'
const PERMITIR_LEITURA = 1

function pasta(base: Directory, nome: string): Directory {
  const destino = new Directory(base, nome)
  destino.create({ idempotent: true, intermediates: true })
  return destino
}

/** Copia o arquivo escolhido para a pasta do app, onde ele continua disponível depois de salvar. */
export async function guardarArquivo(escolhido: ArquivoEscolhido): Promise<ArquivoRevisao> {
  const nome = `${Date.now()}-${nomeSeguro(escolhido.nomeArquivo)}`
  await new File(escolhido.uri).copy(new File(pasta(Paths.document, 'documentos'), nome))
  return { nomeArquivo: escolhido.nomeArquivo, mime: escolhido.mime, tamanho: escolhido.tamanho, uri: `${PREFIXO}${nome}`, conteudoBase64: null }
}

export function arquivoPodeSerAberto(arquivo: ArquivoRevisao): boolean {
  return arquivo.uri.startsWith(PREFIXO) || Boolean(arquivo.conteudoBase64)
}

/** Devolve uma cópia com o nome original, que é o nome que a outra pessoa recebe. */
async function copiaParaUso(arquivo: ArquivoRevisao): Promise<File | null> {
  const destino = new File(pasta(Paths.cache, 'abrir'), nomeSeguro(arquivo.nomeArquivo))
  if (destino.exists) destino.delete()
  if (arquivo.uri.startsWith(PREFIXO)) {
    const guardado = new File(Paths.document, 'documentos', arquivo.uri.slice(PREFIXO.length))
    if (!guardado.exists) return null
    await guardado.copy(destino)
    return destino
  }
  if (!arquivo.conteudoBase64) return null
  destino.create()
  await destino.write(arquivo.conteudoBase64, { encoding: 'base64' })
  return destino
}

/**
 * Imagens aparecem dentro do app nos dois sistemas. PDF e outros formatos: o iPhone mostra dentro do app,
 * e o Android abre no leitor instalado.
 */
export async function visualizarArquivo(arquivo: ArquivoRevisao): Promise<Visualizacao> {
  const copia = await copiaParaUso(arquivo)
  if (!copia) return { tipo: 'indisponivel' }
  const imagem = arquivo.mime.startsWith('image/')
  if (imagem || Platform.OS === 'ios') return { tipo: 'tela', uri: copia.uri, imagem }
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: copia.contentUri, type: arquivo.mime, flags: PERMITIR_LEITURA })
  return { tipo: 'externo', mensagem: 'O arquivo foi aberto no leitor do celular.' }
}

/** Abre o compartilhamento do celular, onde a pessoa escolhe o WhatsApp e o contato. Devolve um aviso, se houver. */
export async function enviarArquivo(arquivo: ArquivoRevisao): Promise<string | null> {
  const copia = await copiaParaUso(arquivo)
  if (!copia) return 'Este arquivo não está mais neste aparelho. Publique uma nova revisão.'
  if (!(await Sharing.isAvailableAsync())) return 'Este aparelho não permite compartilhar arquivos.'
  await Sharing.shareAsync(copia.uri, { mimeType: arquivo.mime, dialogTitle: arquivo.nomeArquivo })
  return null
}
