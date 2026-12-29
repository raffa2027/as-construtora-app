/** Só o site instalado no iPhone precisa: no resto, o navegador imprime sozinho. */
export function semImpressao(): boolean {
  return false
}

export async function gerarArquivoPdf(_html: string, _titulo: string): Promise<File> {
  throw new Error('Disponível só na versão web.')
}
