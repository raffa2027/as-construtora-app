import { describe, expect, it } from 'vitest'
import { anotarGuiaDaVistoria } from '@/domain/vistoriaPaga'
import type { BaseDados } from '@/domain/tipos'

const relogio = { novoId: () => 'id', agora: () => '2026-12-24T12:00:00.000Z' }
const base = {
  unidades: [{ id: 'ap-1', obraId: 'obra-1' }],
  categoriasDespesa: [{ id: 'vist', nome: 'Vistoria e laudo da Caixa' }, { id: 'itbi', nome: 'ITBI da venda' }],
  laudosUnidade: [],
} as unknown as BaseDados

const anotar = (dados: BaseDados, pagoEm: string, categoriaId = 'vist') => anotarGuiaDaVistoria(dados, { unidadeId: 'ap-1', categoriaId }, pagoEm, 'Admin', relogio)
const com = (laudo: object) => ({ ...base, laudosUnidade: [{ id: 'ap-1', unidadeId: 'ap-1', ...laudo }] }) as unknown as BaseDados

describe('pagamento da vistoria anotado no laudo', () => {
  it('preenche a guia paga e o pedido com a data do pagamento', () => {
    expect(anotar(base, '2026-12-20').laudosUnidade[0]).toMatchObject({ vistoriaSolicitadaEm: '2026-12-20', guiaPagaEm: '2026-12-20', laudoEm: null })
  })

  it('não altera o que já está preenchido', () => {
    const dados = com({ vistoriaSolicitadaEm: '2026-12-10', guiaPagaEm: null, vistoriaEm: null, laudoEm: null })
    expect(anotar(dados, '2026-12-20').laudosUnidade[0]).toMatchObject({ vistoriaSolicitadaEm: '2026-12-10', guiaPagaEm: '2026-12-20' })
    const completo = com({ vistoriaSolicitadaEm: '2026-12-10', guiaPagaEm: '2026-12-11', vistoriaEm: null, laudoEm: null })
    expect(anotar(completo, '2026-12-20')).toBe(completo)
  })

  it('não cria datas fora de ordem', () => {
    const dados = com({ vistoriaSolicitadaEm: '2026-12-10', guiaPagaEm: null, vistoriaEm: '2026-12-15', laudoEm: null })
    expect(anotar(dados, '2026-12-20')).toBe(dados)
  })

  it('ignora os outros custos', () => {
    expect(anotar(base, '2026-12-20', 'itbi')).toBe(base)
  })
})
