import { linhasDeCompra } from '@/domain/estoque'
import { gruposDePedidos, nomeDaPessoa, pedidoMostrado, tituloDoPedido, totaisDoPedido } from '@/domain/pedidos'
import { ROTULO_DOCUMENTO } from '@/domain/recebimentos'
import type { AnexoRecebimento, BaseDados, SituacaoOrcamento } from '@/domain/tipos'

/**
 * Consulta dos documentos de compra de uma obra: as notas fiscais e os pedidos de venda que chegaram com as entregas
 * e os pedidos de compra feitos. Só leitura: cada linha leva ao pedido, onde ficam os anexos e as correções.
 */

export type TipoDeDocumentoDeCompra = 'nota_fiscal' | 'pedido_venda' | 'pedido_compra'
export type FiltroDeDocumentoDeCompra = TipoDeDocumentoDeCompra | 'todos'

export const ROTULO_TIPO: Record<TipoDeDocumentoDeCompra, string> = {
  nota_fiscal: ROTULO_DOCUMENTO.nota_fiscal,
  pedido_venda: ROTULO_DOCUMENTO.pedido_venda,
  pedido_compra: 'Pedido de compra',
}

export type DocumentoDeCompra = {
  id: string
  tipo: TipoDeDocumentoDeCompra
  /** "Nota fiscal 1234", "Pedido de compra 3". */
  titulo: string
  fornecedor: string
  /** aaaa-mm-dd */
  data: string
  valor: number
  numeroPedido: number
  /** Pedido onde o documento é consultado (a revisão aprovada, ou a em andamento). */
  pedidoId: string | null
  anexos: AnexoRecebimento[]
  /** Só nos pedidos de compra. */
  situacao?: SituacaoOrcamento
  /** Só nas notas e pedidos de venda: a entrega ainda está sem foto ou PDF. */
  semAnexo: boolean
}

export function documentosDeCompra(base: BaseDados, obraId: string): DocumentoDeCompra[] {
  const grupos = gruposDePedidos(base, obraId)
  const fornecedorDe = (id: string | null) => {
    const pessoa = base.pessoas.find((item) => item.id === id)
    return pessoa ? nomeDaPessoa(pessoa) : ''
  }
  const valorDaEntrega = new Map<string, number>()
  for (const linha of linhasDeCompra(base, obraId)) valorDaEntrega.set(linha.recebimentoId, (valorDaEntrega.get(linha.recebimentoId) ?? 0) + linha.quantidade * linha.precoLiquido)
  const documentos: DocumentoDeCompra[] = []
  for (const entrega of base.recebimentos) {
    if (entrega.obraId !== obraId || entrega.tipo !== 'entrega' || !entrega.documento) continue
    const grupo = grupos.find((item) => item.numero === entrega.numeroPedido)
    const pedido = grupo ? (grupo.vigente ?? pedidoMostrado(grupo)) : null
    documentos.push({
      id: entrega.id, tipo: entrega.documento, titulo: `${ROTULO_DOCUMENTO[entrega.documento]} ${entrega.numeroDocumento}`, fornecedor: fornecedorDe(pedido?.fornecedorId ?? null),
      data: entrega.data, valor: Math.round((valorDaEntrega.get(entrega.id) ?? 0) * 100) / 100, numeroPedido: entrega.numeroPedido, pedidoId: pedido?.id ?? null,
      anexos: entrega.anexos, semAnexo: entrega.anexos.length === 0,
    })
  }
  for (const grupo of grupos) {
    const pedido = pedidoMostrado(grupo)
    if (!pedido) continue
    documentos.push({
      id: pedido.id, tipo: 'pedido_compra', titulo: tituloDoPedido(pedido.numero), fornecedor: fornecedorDe(pedido.fornecedorId), data: pedido.criadoEm.slice(0, 10),
      valor: totaisDoPedido(pedido).total, numeroPedido: pedido.numero, pedidoId: pedido.id, anexos: [], situacao: pedido.situacao, semAnexo: false,
    })
  }
  return documentos.sort((a, b) => b.data.localeCompare(a.data) || b.numeroPedido - a.numeroPedido)
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Filtra por tipo e por um trecho do título (número) ou do fornecedor. */
export function filtrarDocumentosDeCompra(lista: DocumentoDeCompra[], filtro: FiltroDeDocumentoDeCompra, termo: string): DocumentoDeCompra[] {
  const busca = semAcento(termo.trim())
  return lista.filter((item) => (filtro === 'todos' || item.tipo === filtro) && (!busca || semAcento(`${item.titulo} ${item.fornecedor}`).includes(busca)))
}
