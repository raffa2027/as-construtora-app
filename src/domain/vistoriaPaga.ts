import { chaveDaAtividade } from '@/domain/atividades'
import type { BaseDados, Despesa, LaudoDaUnidade, Relogio } from '@/domain/tipos'

/**
 * Ao pagar o custo da vistoria de um apartamento, anota a guia paga no laudo da Caixa e, se faltar, o pedido da vistoria.
 * Só preenche o que está vazio, e nunca cria datas fora de ordem (pedido, guia, vistoria).
 */
export function anotarGuiaDaVistoria(base: BaseDados, despesa: Pick<Despesa, 'unidadeId' | 'categoriaId'>, pagoEm: string, autorNome: string, relogio: Relogio): BaseDados {
  const unidade = base.unidades.find((item) => item.id === despesa.unidadeId)
  const categoria = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
  if (!unidade || !categoria || !chaveDaAtividade(categoria.nome).includes('vistoria')) return base
  const atual = base.laudosUnidade.find((item) => item.unidadeId === unidade.id)
  const pedido = atual?.vistoriaSolicitadaEm ?? null
  const guia = atual?.guiaPagaEm ?? null
  const vistoria = atual?.vistoriaEm ?? atual?.laudoEm ?? null

  const novaGuia = guia ?? ((!pedido || pedido <= pagoEm) && (!vistoria || pagoEm <= vistoria) ? pagoEm : null)
  const referencia = novaGuia && novaGuia < pagoEm ? novaGuia : pagoEm
  const novoPedido = pedido ?? (!vistoria || referencia <= vistoria ? referencia : null)
  if (novaGuia === guia && novoPedido === pedido) return base

  const laudo: LaudoDaUnidade = {
    ...(atual ?? { id: unidade.id, obraId: unidade.obraId, unidadeId: unidade.id, vistoriaEm: null, acompanhouNome: '', laudoEm: null, validadeAte: null, observacao: '', anexos: [] }),
    vistoriaSolicitadaEm: novoPedido, guiaPagaEm: novaGuia, atualizadoEm: relogio.agora(), atualizadoPorNome: autorNome,
  }
  return { ...base, laudosUnidade: [...base.laudosUnidade.filter((item) => item.unidadeId !== unidade.id), laudo] }
}
