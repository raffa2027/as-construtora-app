export type TipoDeArquivo = { sigla: string; nome: string; cor: string }

const CONHECIDOS: [RegExp, TipoDeArquivo][] = [
  [/^pdf$/, { sigla: 'PDF', nome: 'PDF', cor: '#C0392B' }],
  [/^(xls|xlsx|csv|ods)$/, { sigla: 'XLS', nome: 'Planilha', cor: '#1E7E45' }],
  [/^(doc|docx|odt|rtf|txt)$/, { sigla: 'DOC', nome: 'Documento', cor: '#2B6CB0' }],
  [/^(jpg|jpeg|png|heic|heif|webp|gif)$/, { sigla: 'IMG', nome: 'Imagem', cor: '#8E5BB5' }],
]

/** O símbolo do anexo, pelo fim do nome do arquivo; sem ele, pelo tipo informado pelo aparelho. */
export function tipoDeArquivo(nome: string, mime: string): TipoDeArquivo {
  const extensao = /\.([a-z0-9]{1,4})$/i.exec(nome.trim())?.[1]?.toLowerCase()
    ?? (mime === 'application/pdf' ? 'pdf' : mime.startsWith('image/') ? 'jpg' : '')
  return CONHECIDOS.find(([padrao]) => padrao.test(extensao))?.[1] ?? { sigla: extensao.toUpperCase() || 'ARQ', nome: 'Arquivo', cor: '#6B7280' }
}
