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

export function nomeSeguro(nome: string): string {
  return nome.replace(/[/\\?%*:|"<>#]/g, '-').trim() || 'arquivo'
}
