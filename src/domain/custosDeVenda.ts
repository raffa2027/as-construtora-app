import { GRUPOS_DE_VENDA } from '@/domain/categoriasDespesa'
import type { BaseDados, Despesa } from '@/domain/tipos'

/**
 * Custo de venda é o de um apartamento ou o de um grupo de vendas: "Vendas" (o dos apartamentos) ou "Custos de vendas" (o da lista inicial). Nasce e é consultado em Vendas: não aparece em Despesas da obra.
 * Continua contando em contas a pagar, fluxo de caixa e resultado.
 */

export function ehGrupoDeVenda(grupo: { id: string; nome: string }): boolean {
  return grupo.id === 'gd-vendas' || ['vendas', 'custos de vendas'].includes(grupo.nome.trim().toLowerCase())
}

export function ehCategoriaDeVenda(base: Pick<BaseDados, 'categoriasDespesa' | 'gruposDespesa'>, categoriaId: string): boolean {
  const grupoId = base.categoriasDespesa.find((item) => item.id === categoriaId)?.grupoId
  const grupo = base.gruposDespesa.find((item) => item.id === grupoId)
  return Boolean(grupo && ehGrupoDeVenda(grupo))
}

// Comissão e corretagem são do apartamento (botão próprio); as da lista de Vendas (ITBI, cartório, Caixa) também.
const chave = (nome: string) => nome.trim().toLowerCase()
const doApartamento = new Set(GRUPOS_DE_VENDA.find((grupo) => grupo.nome === 'Custos de vendas')!.categorias.map(chave))

/** Tipos que se lançam em "Custos gerais de venda": publicidade, estande e os que o administrador criar. */
export function categoriasDeVendaGerais(base: Pick<BaseDados, 'categoriasDespesa' | 'gruposDespesa'>): { id: string; nome: string }[] {
  return base.categoriasDespesa
    .filter((item) => !item.inativo && !item.automatica && ehCategoriaDeVenda(base, item.id) && !doApartamento.has(chave(item.nome)) && !/comiss|corretagem/.test(chave(item.nome)))
    .map((item) => ({ id: item.id, nome: item.nome }))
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
