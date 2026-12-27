import type { BaseDados, ContaRecorrente, Despesa } from '@/domain/tipos'

/** O que é da SPE: o lançado na obra dela e o administrativo dela. */
function daSpe(base: Pick<BaseDados, 'obras'>, obraId: string) {
  const empresaId = base.obras.find((item) => item.id === obraId)?.empresaDeVendasId
  return (item: { obraId: string | null; empresaId?: string }) => item.obraId === obraId || (!item.obraId && Boolean(empresaId) && item.empresaId === empresaId)
}

/** Contas que se repetem da SPE ainda ativas: a baixa pausa todas. */
export const recorrentesQueABaixaPausa = (base: Pick<BaseDados, 'obras' | 'contasRecorrentes'>, obraId: string): ContaRecorrente[] =>
  base.contasRecorrentes.filter((item) => item.ativa && daSpe(base, obraId)(item))

export function pausarRecorrentesDaSpe(base: BaseDados, obraId: string): BaseDados {
  const ids = new Set(recorrentesQueABaixaPausa(base, obraId).map((item) => item.id))
  if (ids.size === 0) return base
  return { ...base, contasRecorrentes: base.contasRecorrentes.map((item) => (ids.has(item.id) ? { ...item, ativa: false } : item)) }
}

/** Contas da SPE em aberto que vencem depois da data da baixa (aaaa-mm-dd). Só para avisar: nada é apagado. */
export const contasQueVencemDepoisDaBaixa = (base: Pick<BaseDados, 'obras' | 'despesas'>, obraId: string, data: string): Despesa[] =>
  base.despesas
    .filter((item) => item.situacao === 'a_pagar' && (item.vencimento ?? item.data) > data && daSpe(base, obraId)(item))
    .sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data))

/** A SPE da obra já foi baixada. */
export const speBaixada = (base: Pick<BaseDados, 'obras'>, obraId: string | null): boolean =>
  Boolean(obraId && base.obras.find((item) => item.id === obraId)?.speBaixadaEm)

/** O pedido é pago pela matriz. Se a baixa for desfeita, volta a ser da SPE. */
export const pedidoDaMatriz = (base: Pick<BaseDados, 'obras' | 'pedidos'>, obraId: string, numero: number): boolean =>
  speBaixada(base, obraId) && base.pedidos.some((item) => item.obraId === obraId && item.numero === numero && item.daMatriz)

/** Marca a obra na baixa (e pausa as contas que se repetem) ou desmarca quando a baixa é desfeita. */
export function marcarBaixaDaSpe(base: BaseDados, obraId: string, data: string | null): BaseDados {
  const pausada = data ? pausarRecorrentesDaSpe(base, obraId) : base
  return { ...pausada, obras: pausada.obras.map((item) => (item.id === obraId ? { ...item, speBaixadaEm: data } : item)) }
}

/**
 * Para o financeiro, depois da baixa: na matriz, da obra da SPE só entra o que é pago por ela; na SPE, o que não é.
 * Só para mostrar: nunca grave a partir dela.
 */
export function separarPosObraDaSpe(base: BaseDados, naMatriz: boolean): BaseDados {
  const baixadas = new Set(base.obras.filter((item) => item.speBaixadaEm).map((item) => item.id))
  if (baixadas.size === 0) return base
  const fora = (obraId: string | null) => Boolean(obraId && baixadas.has(obraId))
  const despesa = (item: Despesa) => !fora(item.obraId) || Boolean(item.daMatriz) === naMatriz
  const pedido = (item: { obraId: string }, numero: number) => !fora(item.obraId) || pedidoDaMatriz(base, item.obraId, numero) === naMatriz
  // O resto da obra (vendas, contratos e empreitadas) é sempre da SPE.
  const daSpeSo = (item: { obraId: string }) => !naMatriz || !fora(item.obraId)
  return {
    ...base,
    despesas: base.despesas.filter(despesa),
    pedidos: base.pedidos.filter((item) => pedido(item, item.numero)),
    planosPagamentoCompra: base.planosPagamentoCompra.filter((item) => pedido(item, item.numeroPedido)),
    pagamentosCompra: base.pagamentosCompra.filter((item) => pedido(item, item.numeroPedido)),
    recebimentos: base.recebimentos.filter((item) => pedido(item, item.numeroPedido)),
    contratosServico: base.contratosServico.filter(daSpeSo),
    contratosEmpreitada: base.contratosEmpreitada.filter(daSpeSo),
    vendasUnidade: base.vendasUnidade.filter(daSpeSo),
  }
}
