import { linhasDeCompra } from '@/domain/estoque'
import { gruposDePedidos, itensComDesconto, nomeDaPessoa, pedidoMostrado, tituloDoPedido, totaisDoPedido } from '@/domain/pedidos'
import { diferencaDaNota, ROTULO_DOCUMENTO, situacaoDoRecebimento, type SituacaoDoRecebimento } from '@/domain/recebimentos'
import type { AnexoRecebimento, BaseDados, DestinoPedido, SituacaoOrcamento } from '@/domain/tipos'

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

/** Chave do destino: "estoque" ou "etapa:<id>". Item sem destino fica em "sem". */
export function chaveDoDestino(destino: DestinoPedido | null | undefined): string {
  if (!destino) return 'sem'
  if (destino.tipo === 'pos_obra') return 'pos_obra'
  return destino.tipo === 'estoque' ? 'estoque' : `etapa:${destino.etapaId}`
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
  /** Quanto do valor vai para cada destino (etapa ou estoque). */
  partes: { destino: string; valor: number }[]
  numeroPedido: number
  /** Pedido onde o documento é consultado (a revisão aprovada, ou a em andamento). */
  pedidoId: string | null
  anexos: AnexoRecebimento[]
  /** Só nos pedidos de compra. */
  situacao?: SituacaoOrcamento
  /** Só nos pedidos de compra aprovados: em que pé está a entrega. */
  recebimento?: SituacaoDoRecebimento
  /** Só nas notas e pedidos de venda: a entrega ainda está sem foto ou PDF. */
  semAnexo: boolean
  /** Só nas notas e pedidos de venda com valor informado: quanto a nota veio a mais (+) ou a menos (−) que o pedido. Ausente se bate. */
  diferenca?: number
  /** A diferença já foi conferida pelo administrador. */
  diferencaConferida?: boolean
}

function partesDoPedido(pedido: Parameters<typeof itensComDesconto>[0]): { destino: string; valor: number }[] {
  const mapa = new Map<string, number>()
  for (const linha of itensComDesconto(pedido)) mapa.set(chaveDoDestino(linha.item.destino), (mapa.get(chaveDoDestino(linha.item.destino)) ?? 0) + linha.liquido)
  return [...mapa].map(([destino, valor]) => ({ destino, valor: Math.round(valor * 100) / 100 }))
}

export function documentosDeCompra(base: BaseDados, obraId: string): DocumentoDeCompra[] {
  const grupos = gruposDePedidos(base, obraId)
  const fornecedorDe = (id: string | null) => {
    const pessoa = base.pessoas.find((item) => item.id === id)
    return pessoa ? nomeDaPessoa(pessoa) : ''
  }
  const partesDaEntrega = new Map<string, Map<string, number>>()
  for (const linha of linhasDeCompra(base, obraId)) {
    const partes = partesDaEntrega.get(linha.recebimentoId) ?? new Map<string, number>()
    const chave = chaveDoDestino(linha.destino)
    partes.set(chave, (partes.get(chave) ?? 0) + linha.quantidade * linha.precoLiquido)
    partesDaEntrega.set(linha.recebimentoId, partes)
  }
  const emLista = (mapa: Map<string, number> | undefined) => [...(mapa ?? new Map<string, number>())].map(([destino, valor]) => ({ destino, valor: Math.round(valor * 100) / 100 }))
  const documentos: DocumentoDeCompra[] = []
  for (const entrega of base.recebimentos) {
    if (entrega.obraId !== obraId || entrega.tipo !== 'entrega' || !entrega.documento) continue
    const grupo = grupos.find((item) => item.numero === entrega.numeroPedido)
    const pedido = grupo ? (grupo.vigente ?? pedidoMostrado(grupo)) : null
    documentos.push({
      id: entrega.id, tipo: entrega.documento, titulo: `${ROTULO_DOCUMENTO[entrega.documento]} ${entrega.numeroDocumento}`, fornecedor: fornecedorDe(pedido?.fornecedorId ?? null),
      data: entrega.data, partes: emLista(partesDaEntrega.get(entrega.id)), valor: 0, numeroPedido: entrega.numeroPedido, pedidoId: pedido?.id ?? null,
      anexos: entrega.anexos, semAnexo: entrega.anexos.length === 0,
      ...(diferencaDaNota(entrega) !== 0 ? { diferenca: diferencaDaNota(entrega), diferencaConferida: Boolean(entrega.diferencaConferida) } : {}),
    })
  }
  for (const grupo of grupos) {
    const pedido = pedidoMostrado(grupo)
    if (!pedido) continue
    documentos.push({
      id: pedido.id, tipo: 'pedido_compra', titulo: tituloDoPedido(pedido.numero), fornecedor: fornecedorDe(pedido.fornecedorId), data: pedido.criadoEm.slice(0, 10),
      valor: totaisDoPedido(pedido).total, partes: partesDoPedido(pedido), numeroPedido: pedido.numero, pedidoId: pedido.id, anexos: [], situacao: pedido.situacao, semAnexo: false,
      recebimento: pedido.situacao === 'aprovado' ? situacaoDoRecebimento(base, pedido) : undefined,
    })
  }
  for (const documento of documentos) if (documento.tipo !== 'pedido_compra') documento.valor = Math.round(documento.partes.reduce((soma, parte) => soma + parte.valor, 0) * 100) / 100
  return documentos.sort((a, b) => b.data.localeCompare(a.data) || b.numeroPedido - a.numeroPedido)
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Filtra por tipo e por um trecho do título (número) ou do fornecedor. */
export function filtrarDocumentosDeCompra(lista: DocumentoDeCompra[], filtro: FiltroDeDocumentoDeCompra, termo: string, destino = ''): DocumentoDeCompra[] {
  const busca = semAcento(termo.trim())
  return lista
    .filter((item) => (filtro === 'todos' || item.tipo === filtro) && (!busca || semAcento(`${item.titulo} ${item.fornecedor}`).includes(busca)))
    .filter((item) => !destino || item.partes.some((parte) => parte.destino === destino))
    // Com uma etapa escolhida, o valor mostrado é só o que vai para ela.
    .map((item) => (destino ? { ...item, valor: Math.round(item.partes.filter((parte) => parte.destino === destino).reduce((soma, parte) => soma + parte.valor, 0) * 100) / 100 } : item))
}
