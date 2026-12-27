import { describe, expect, it } from 'vitest'
import { tipoDeArquivo } from '@/domain/tipoDeArquivo'

describe('símbolo do anexo', () => {
  it('reconhece pelo fim do nome e, sem ele, pelo tipo', () => {
    expect(tipoDeArquivo('Orçamento.PDF', '').sigla).toBe('PDF')
    expect(tipoDeArquivo('medição.xlsx', '').sigla).toBe('XLS')
    expect(tipoDeArquivo('memorial.docx', '').sigla).toBe('DOC')
    expect(tipoDeArquivo('foto', 'image/jpeg').sigla).toBe('IMG')
    expect(tipoDeArquivo('projeto.dwg', '').sigla).toBe('DWG')
    expect(tipoDeArquivo('sem-nome', '').sigla).toBe('ARQ')
  })
})
