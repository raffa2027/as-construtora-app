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
