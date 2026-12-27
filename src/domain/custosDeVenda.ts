import type { BaseDados, Despesa } from '@/domain/tipos'

/**
 * Custo de venda é o de um apartamento ou o do grupo Vendas. Nasce e é consultado em Vendas: não aparece em Despesas da obra.
 * Continua contando em contas a pagar, fluxo de caixa e resultado.
 */

export function ehCategoriaDeVenda(base: Pick<BaseDados, 'categoriasDespesa' | 'gruposDespesa'>, categoriaId: string): boolean {
  const grupoId = base.categoriasDespesa.find((item) => item.id === categoriaId)?.grupoId
  return base.gruposDespesa.find((item) => item.id === grupoId)?.nome.trim().toLowerCase() === 'vendas'
}

export const ehCustoDeVenda = (base: Pick<BaseDados, 'categoriasDespesa' | 'gruposDespesa'>, despesa: Pick<Despesa, 'unidadeId' | 'categoriaId'>): boolean =>
  Boolean(despesa.unidadeId) || ehCategoriaDeVenda(base, despesa.categoriaId)

/** A base sem os custos de venda da obra, para as telas de Despesas. As da empresa não mudam. */
export function semCustosDeVenda(base: BaseDados, obraId: string | null): BaseDados {
  return obraId ? { ...base, despesas: base.despesas.filter((item) => item.obraId !== obraId || !ehCustoDeVenda(base, item)) } : base
}

/** Gastos de venda da obra toda (placa, anúncio), sem apartamento. */
export const custosGeraisDeVenda = (base: BaseDados, obraId: string): Despesa[] =>
  base.despesas.filter((item) => item.obraId === obraId && !item.unidadeId && ehCategoriaDeVenda(base, item.categoriaId)).sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data))
