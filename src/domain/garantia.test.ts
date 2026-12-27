import { describe, expect, it } from 'vitest'
import { apartamentosVendidos, fimDaGarantia, garantiaVencida } from '@/domain/garantia'
import type { BaseDados } from '@/domain/tipos'

describe('garantia', () => {
  it('vale cinco anos do habite-se, inclusive no último dia', () => {
    expect(fimDaGarantia('2027-03-10')).toBe('2032-03-10')
    expect(fimDaGarantia('2028-02-29')).toBe('2033-02-28')
    expect(fimDaGarantia(null)).toBeNull()
    expect(garantiaVencida('2032-03-10', '2032-03-10')).toBe(false)
    expect(garantiaVencida('2032-03-10', '2032-03-11')).toBe(true)
  })

  it('lista só o apartamento com contrato assinado e sem desistência', () => {
    const venda = (unidadeId: string, etapas: string[], extra = {}) => ({ unidadeId, etapas: etapas.map((chave) => ({ chave })), interessado: 'Ana', cliente: null, ...extra })
    const base = {
      unidades: ['1', '2', '3'].map((numero) => ({ id: numero, obraId: 'o', numero })),
      vendasUnidade: [venda('1', ['minuta'], { chavesEm: '2028-03-15' }), venda('2', ['documentos']), venda('3', ['minuta'], { desistiuEm: '2027-01-01' })],
    } as unknown as BaseDados
    expect(apartamentosVendidos(base, 'o').map((item) => [item.unidadeId, item.chavesEm])).toEqual([['1', '2028-03-15']])
  })
})
