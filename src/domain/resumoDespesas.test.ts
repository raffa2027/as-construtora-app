import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { htmlDoResumo, resumoDeDespesas, valorDaEntrega } from '@/domain/resumoDespesas'
import type { BaseDados, PagamentoEmpreitada, RecebimentoCompra } from '@/domain/tipos'

function cenario() {
  const inicial = criarBaseInicial()
  const base: BaseDados = {
    ...inicial,
    obras: [...inicial.obras, { ...inicial.obras[0], id: 'obra-1', nome: 'Obra <1>' }],
    gruposDespesa: [{ id: 'g1', nome: 'Terreno', uso: 'obra' }, { id: 'g2', nome: 'Mão de obra', uso: 'obra' }, { id: 'g3', nome: 'Compra de materiais', uso: 'obra' }, { id: 'g4', nome: 'Empresa', uso: 'empresa' }],
    categoriasDespesa: [
      { id: 'c1', grupoId: 'g1', nome: 'ITBI' },
      { id: 'cat-empreitadas', grupoId: 'g2', nome: 'Empreitadas', automatica: true },
      { id: 'cat-pedidos-de-compra', grupoId: 'g3', nome: 'Pedidos de compra', automatica: true },
      { id: 'c4', grupoId: 'g4', nome: 'Contabilidade' },
    ],
    despesas: [
      { id: 'd1', obraId: 'obra-1', categoriaId: 'c1', descricao: 'itbi', valor: 1000, data: '2026-12-05', mesReferencia: '2026-11', recebedor: '', etapaId: null, observacao: '', anexos: [], criadoEm: '', criadoPorId: '', criadoPorNome: '' },
      { id: 'd2', obraId: 'obra-1', categoriaId: 'c1', descricao: 'taxa', valor: 200, data: '2026-12-20', situacao: 'a_pagar', vencimento: '2026-12-20', recebedor: '', etapaId: null, observacao: '', anexos: [], criadoEm: '', criadoPorId: '', criadoPorNome: '' },
      { id: 'd3', obraId: null, categoriaId: 'c4', descricao: 'contador', valor: 800, data: '2026-12-13', recebedor: '', etapaId: null, observacao: '', anexos: [], criadoEm: '', criadoPorId: '', criadoPorNome: '' },
    ],
    pagamentosEmpreitada: [{ id: 'p1', obraId: 'obra-1', etapaId: 'e', contratoId: 'k', data: '2026-12-10', valor: 500, observacao: '', criadoEm: '', criadoPorId: '', criadoPorNome: '', anexos: [] } as PagamentoEmpreitada],
    recebimentos: [
      { id: 'r1', obraId: 'obra-1', numeroPedido: 1, tipo: 'entrega', documento: null, numeroDocumento: '1', data: '2026-11-15', itens: [{ itemId: 'i1', quantidade: 10, precoLiquido: 12.5 }], observacao: '', anexos: [], criadoEm: '', criadoPorId: '', criadoPorNome: '' } as RecebimentoCompra,
      { id: 'r2', obraId: 'obra-1', numeroPedido: 1, tipo: 'encerramento', documento: null, numeroDocumento: '', data: '2026-11-20', itens: [], observacao: '', anexos: [], criadoEm: '', criadoPorId: '', criadoPorNome: '' } as RecebimentoCompra,
    ],
  }
  return base
}

describe('resumo de despesas', () => {
  it('soma despesas, mão de obra paga e material recebido por grupo e categoria, com o a pagar à parte', () => {
    const base = cenario()
    const resumo = resumoDeDespesas(base, 'obra-1', '')
    expect(resumo.meses).toEqual(['2026-11', '2026-12'])
    expect(resumo.pago).toBe(1000 + 500 + 125)
    expect(resumo.aPagar).toBe(200)
    expect(resumo.grupos.map((g) => g.nome)).toEqual(['Compra de materiais', 'Mão de obra', 'Terreno'])
    expect(resumo.grupos[2]).toMatchObject({ pago: 1000, aPagar: 200 })
    expect(resumo.grupos[1].categorias[0]).toMatchObject({ nome: 'Empreitadas', pago: 500 })
    expect(resumo.grupos[0].categorias[0]).toMatchObject({ nome: 'Pedidos de compra', pago: 125 })
  })

  it('o mês filtra cada fonte pelo seu mês: referência, pagamento e entrega', () => {
    const base = cenario()
    expect(resumoDeDespesas(base, 'obra-1', '2026-11')).toMatchObject({ pago: 1000 + 125, aPagar: 0 })
    expect(resumoDeDespesas(base, 'obra-1', '2026-12')).toMatchObject({ pago: 500, aPagar: 200 })
    expect(resumoDeDespesas(base, 'obra-1', '2027-01').grupos).toEqual([])
  })

  it('a empresa tem o seu resumo, separado, sem mão de obra nem material', () => {
    const base = cenario()
    const resumo = resumoDeDespesas(base, null, '')
    expect(resumo.grupos.map((g) => g.nome)).toEqual(['Empresa'])
    expect(resumo.pago).toBe(800)
    expect(resumoDeDespesas(base, 'obra-1', '').grupos.some((g) => g.nome === 'Empresa')).toBe(false)
  })

  it('valor numa categoria que não existe mais não some', () => {
    const base = cenario()
    const sem = { ...base, categoriasDespesa: base.categoriasDespesa.filter((c) => c.id !== 'c1') }
    const resumo = resumoDeDespesas(sem, 'obra-1', '')
    expect(resumo.grupos.at(-1)).toMatchObject({ nome: 'Sem categoria', pago: 1000, aPagar: 200 })
    expect(resumo.pago).toBe(1625)
  })

  it('entrega antiga, sem preço guardado, não quebra', () => {
    const base = cenario()
    const antiga = { ...base.recebimentos[0], itens: [{ itemId: 'i1', quantidade: 3 }] } as RecebimentoCompra
    expect(valorDaEntrega(base, antiga)).toBe(0)
  })

  it('o HTML do relatório escapa o nome da obra e traz os totais', () => {
    const html = htmlDoResumo(cenario(), 'obra-1', '', '2026-12-13')
    expect(html).toContain('Obra &lt;1&gt;')
    expect(html).not.toContain('Obra <1>')
    expect(html).toContain('Total geral')
    expect(html).toContain('13/12/2026')
    expect(html).toContain('A pagar')
  })
})
