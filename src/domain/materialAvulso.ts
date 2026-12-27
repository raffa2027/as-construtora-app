import type { BaseDados, DestinoPedido } from '@/domain/tipos'

/**
 * Material comprado direto, fora do pedido de compra, e lançado como despesa. Cada material tem quantidade, valor e destino,
 * como na compra: vai para o estoque da obra ou direto para uma etapa.
 */

export const ID_CATEGORIA_MATERIAL_AVULSO = 'cat-material-avulso'

export type LinhaAvulsa = {
  id: string
  despesaId: string
  data: string
  criadoEm: string
  fornecedor: string
  materialId: string
  nome: string
  unidade: string
  quantidade: number
  /** Quanto foi pago por esta linha. */
  valor: number
  destino: DestinoPedido
}

export function linhasAvulsas(base: { despesas?: BaseDados['despesas'] }, obraId: string): LinhaAvulsa[] {
  return (base.despesas ?? [])
    .filter((despesa) => despesa.obraId === obraId)
    .flatMap((despesa) => (despesa.materiais ?? []).map((item) => ({ ...item, id: `${despesa.id}:${item.id}`, despesaId: despesa.id, data: despesa.data, criadoEm: despesa.criadoEm, fornecedor: despesa.recebedor })))
}
