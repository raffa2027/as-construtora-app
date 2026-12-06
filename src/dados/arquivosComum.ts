export type ArquivoEscolhido = {
  nomeArquivo: string
  mime: string
  tamanho: number | null
  uri: string
  base64: string | null
}

export type Visualizacao =
  | { tipo: 'tela'; uri: string; imagem: boolean }
  | { tipo: 'externo'; mensagem: string }
  | { tipo: 'indisponivel' }

/** Nome aceito pelo Storage: sem acento, espaço ou símbolo. */
export function nomeNoStorage(nome: string): string {
  const limpo = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return limpo || 'arquivo'
}

/** Nome do arquivo baixado da nuvem, na pasta do aparelho. */
export function nomeLocalRemoto(caminho: string): string {
  return nomeNoStorage(caminho.replace(/\//g, '__'))
}

export function nomeSeguro(nome: string): string {
  return nome.replace(/[/\\?%*:|"<>#]/g, '-').trim() || 'arquivo'
}
