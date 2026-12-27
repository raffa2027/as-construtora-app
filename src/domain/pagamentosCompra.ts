import { pedidoDaMatriz } from '@/domain/baixaDaSpe'
import { formatarMoeda } from '@/domain/datas'
import { parcelasDoPlano, pedidoTemCombinado, planoDoPedido } from '@/domain/condicoesPagamento'
import type { Resultado } from '@/domain/operacoes'
import { gruposDePedidos, podeAprovarPedido, totaisDoPedido } from '@/domain/pedidos'
import { dataValida, situacaoDoRecebimento } from '@/domain/recebimentos'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, PagamentoCompra, PedidoCompra, Relogio, TipoPagamentoCompra } from '@/domain/tipos'

/**
 * Pagamento do material por pedido de compra. O fornecedor costuma receber um sinal (se houver) e o resto contra a entrega, ou tudo à vista.
 * É registro do que foi pago fora do app: só o administrador lança e exclui, e quem vê o pedido consulta.
 * Total do pedido: o valor aprovado; se o pedido foi encerrado antes de chegar tudo, vale só o que chegou.
 */

export const SO_ADMIN_PAGA_COMPRA = 'Só o administrador registra ou exclui pagamento de compra.'
export const ROTULO_TIPO_PAGAMENTO: Record<TipoPagamentoCompra, string> = { sinal: 'Sinal', contra_entrega: 'Contra a entrega', a_vista: 'À vista', parcela: 'Parcela' }
/** Tipos escolhidos à mão, quando o pedido não tem combinado de parcelas. */
export const OPCOES_TIPO_PAGAMENTO = (Object.keys(ROTULO_TIPO_PAGAMENTO) as TipoPagamentoCompra[]).filter((valor) => valor !== 'parcela').map((valor) => ({ valor, rotulo: ROTULO_TIPO_PAGAMENTO[valor] }))

export const podePagarCompra = podeAprovarPedido

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100

export function pagamentosDoPedido(base: Pick<BaseDados, 'pagamentosCompra'>, obraId: string, numero: number): PagamentoCompra[] {
  return base.pagamentosCompra
    .filter((item) => item.obraId === obraId && item.numeroPedido === numero)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
}

export type SaldoDoPedido = {
  pedido: PedidoCompra
  /** O que vale do pedido: o aprovado, ou só o recebido se ele foi encerrado. */
  total: number
  recebido: number
  pago: number
  /** Total menos pago (nunca negativo). */
  aPagar: number
  /** Recebido menos pago (nunca negativo): o que já é cobrável do fornecedor. */
  aPagarNaEntrega: number
}

export function saldoDoPedido(base: BaseDados, pedido: PedidoCompra): SaldoDoPedido {
  const situacao = situacaoDoRecebimento(base, pedido)
  const total = situacao.estado === 'encerrado' ? situacao.valorRecebido : totaisDoPedido(pedido).total
  const pago = arredondar(pagamentosDoPedido(base, pedido.obraId, pedido.numero).reduce((soma, item) => soma + item.valor, 0))
  return {
    pedido, total, recebido: situacao.valorRecebido, pago,
    aPagar: Math.max(0, arredondar(total - pago)), aPagarNaEntrega: Math.max(0, arredondar(situacao.valorRecebido - pago)),
  }
}

/** Um saldo por pedido aprovado (a revisão que vale), da obra ou de todas. */
export function saldosDosPedidos(base: BaseDados, obraId?: string): SaldoDoPedido[] {
  const lista: SaldoDoPedido[] = []
  for (const obra of base.obras.filter((item) => !obraId || item.id === obraId)) {
    for (const grupo of gruposDePedidos(base, obra.id)) {
      if (grupo.vigente) lista.push(saldoDoPedido(base, grupo.vigente))
    }
  }
  return lista
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

export type EntradaPagamentoCompra = { tipo: TipoPagamentoCompra; parcelaId?: string; data: string; valor: number; observacao: string; anexos?: ArquivoRevisao[] }

export function registrarPagamentoCompra(base: BaseDados, autorId: string, obraId: string, numero: number, entrada: EntradaPagamentoCompra, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podePagarCompra(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_PAGA_COMPRA }
  const vigente = gruposDePedidos(base, obraId).find((grupo) => grupo.numero === numero)?.vigente
  if (!vigente) return { ok: false, erro: 'Só um pedido aprovado recebe pagamento.' }
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) return { ok: false, erro: 'Informe o valor pago.', erros: { valor: 'Informe o valor.' } }
  if (!dataValida(entrada.data)) return { ok: false, erro: 'Informe a data do pagamento.', erros: { data: 'Informe a data.' } }
  if (!(entrada.tipo in ROTULO_TIPO_PAGAMENTO)) return { ok: false, erro: 'Escolha o tipo do pagamento.', erros: { tipo: 'Escolha o tipo.' } }
  if (entrada.parcelaId) {
    const plano = planoDoPedido(base, obraId, numero)
    const linha = plano ? parcelasDoPlano(base, plano, entrada.data).find((item) => item.parcela.id === entrada.parcelaId) : undefined
    if (!linha) return { ok: false, erro: 'Parcela não encontrada neste pedido.', erros: { parcela: 'Escolha a parcela.' } }
    if (arredondar(entrada.valor) > linha.falta + 0.004) {
      return { ok: false, erro: `Este pagamento passa do que falta na parcela. Falta ${formatarMoeda(linha.falta)}.`, erros: { valor: 'Acima do que falta na parcela.' } }
    }
  }
  const saldo = saldoDoPedido(base, vigente)
  if (arredondar(entrada.valor) > saldo.aPagar + 0.004) {
    return { ok: false, erro: `Este pagamento passa do valor do pedido. Falta pagar ${formatarMoeda(saldo.aPagar)}.`, erros: { valor: 'Acima do que falta pagar.' } }
  }
  const pagamento: PagamentoCompra = {
    id: relogio.novoId(), obraId, numeroPedido: numero, tipo: entrada.parcelaId ? 'parcela' : entrada.tipo, ...(entrada.parcelaId ? { parcelaId: entrada.parcelaId } : {}), data: entrada.data, valor: arredondar(entrada.valor), observacao: entrada.observacao.trim(),
    anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  return { ok: true, id: pagamento.id, base: { ...base, pagamentosCompra: [...base.pagamentosCompra, pagamento] } }
}

export function excluirPagamentoCompra(base: BaseDados, autorId: string, pagamentoId: string): Resultado {
  const pagamento = base.pagamentosCompra.find((item) => item.id === pagamentoId)
  if (!pagamento) return { ok: false, erro: 'Pagamento não encontrado.' }
  if (!podePagarCompra(base, autorId, pagamento.obraId)) return { ok: false, erro: SO_ADMIN_PAGA_COMPRA }
  return { ok: true, base: { ...base, pagamentosCompra: base.pagamentosCompra.filter((item) => item.id !== pagamentoId) } }
}

export function anexarAoPagamentoCompra(base: BaseDados, autorId: string, pagamentoId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const pagamento = base.pagamentosCompra.find((item) => item.id === pagamentoId)
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!pagamento || !autor) return { ok: false, erro: 'Pagamento não encontrado.' }
  if (!podePagarCompra(base, autorId, pagamento.obraId)) return { ok: false, erro: SO_ADMIN_PAGA_COMPRA }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF.' }
  const novo = { ...pagamento, anexos: [...pagamento.anexos, ...arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))] }
  return { ok: true, base: { ...base, pagamentosCompra: base.pagamentosCompra.map((item) => (item.id === pagamentoId ? novo : item)) } }
}

/** Pedidos com material já recebido e ainda não pago ao fornecedor. Só o administrador (é quem paga). */
export function comprasAPagarNaEntrega(base: BaseDados, usuarioId: string): SaldoDoPedido[] {
  return saldosDosPedidos(base)
    .filter((item) => item.aPagarNaEntrega > 0.004 && podePagarCompra(base, usuarioId, item.pedido.obraId) && !pedidoTemCombinado(base, item.pedido.obraId, item.pedido.numero))
    .sort((a, b) => a.pedido.obraId.localeCompare(b.pedido.obraId) || a.pedido.numero - b.pedido.numero)
}

/** Dá a baixa no que já chegou e não foi pago, na data informada. */
export function darBaixaNaCompra(base: BaseDados, autorId: string, obraId: string, numero: number, data: string, relogio: Relogio): Resultado {
  const vigente = gruposDePedidos(base, obraId).find((grupo) => grupo.numero === numero)?.vigente
  if (!vigente) return { ok: false, erro: 'Pedido não encontrado.' }
  const saldo = saldoDoPedido(base, vigente)
  if (saldo.aPagarNaEntrega <= 0.004) return { ok: false, erro: 'Não há material recebido a pagar neste pedido.' }
  return registrarPagamentoCompra(base, autorId, obraId, numero, { tipo: 'contra_entrega', data, valor: saldo.aPagarNaEntrega, observacao: '' }, relogio)
}

/** Dá a baixa no que falta de uma parcela do combinado, na data informada. */
export function darBaixaNaParcelaDeCompra(base: BaseDados, autorId: string, obraId: string, numero: number, parcelaId: string, data: string, relogio: Relogio): Resultado {
  const plano = planoDoPedido(base, obraId, numero)
  const linha = plano ? parcelasDoPlano(base, plano, data).find((item) => item.parcela.id === parcelaId) : undefined
  if (!linha) return { ok: false, erro: 'Parcela não encontrada.' }
  if (linha.falta <= 0.004) return { ok: false, erro: 'Esta parcela já está paga.' }
  return registrarPagamentoCompra(base, autorId, obraId, numero, { tipo: 'parcela', parcelaId, data, valor: linha.falta, observacao: '' }, relogio)
}

/** Desfaz a baixa da parcela do combinado: apaga o pagamento ligado a ela, e a parcela volta a ficar em aberto. */
export function desfazerBaixaDaParcelaDeCompra(base: BaseDados, autorId: string, obraId: string, numero: number, parcelaId: string): Resultado {
  if (!podePagarCompra(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_PAGA_COMPRA }
  const ligados = (item: PagamentoCompra) => item.obraId === obraId && item.numeroPedido === numero && item.parcelaId === parcelaId
  if (!base.pagamentosCompra.some(ligados)) return { ok: false, erro: 'Esta parcela não tem pagamento ligado a ela. Abra o pedido para ver os pagamentos.' }
  return { ok: true, base: { ...base, pagamentosCompra: base.pagamentosCompra.filter((item) => !ligados(item)) } }
}

/**
 * O que o resumo e o comparativo mostram do material: o pago no mês do pagamento e o a pagar (total do pedido − pago).
 * Com combinado de parcelas, o a pagar cai no mês do vencimento de cada parcela; a "na entrega" cai no mês da primeira entrega (ou da aprovação, se nada chegou).
 * Sem combinado (pedido antigo), tudo no mês da aprovação.
 */
/** Pedido cujo material foi comprado para o pós-obra (destino Pós-obra nos itens). */
export function pedidoDePosObra(base: Pick<BaseDados, 'pedidos'>, obraId: string, numero: number): boolean {
  return base.pedidos.some((item) => item.obraId === obraId && item.numero === numero && item.itens.some((linha) => linha.destino?.tipo === 'pos_obra'))
}

export function lancamentosDeMaterial(base: BaseDados, obraId: string): { valor: number; mes: string; aPagar: boolean; posObra?: boolean; daMatriz?: boolean }[] {
  const lista = lancamentosDeMaterialBruto(base, obraId)
  return lista.map((item) => (item.numeroPedido !== undefined && pedidoDePosObra(base, obraId, item.numeroPedido) ? { valor: item.valor, mes: item.mes, aPagar: item.aPagar, ...(pedidoDaMatriz(base, obraId, item.numeroPedido) ? { daMatriz: true } : {}), posObra: true } : { valor: item.valor, mes: item.mes, aPagar: item.aPagar }))
}

function lancamentosDeMaterialBruto(base: BaseDados, obraId: string): { valor: number; mes: string; aPagar: boolean; numeroPedido?: number }[] {
  const lista: { valor: number; mes: string; aPagar: boolean; numeroPedido?: number }[] = []
  for (const pagamento of base.pagamentosCompra.filter((item) => item.obraId === obraId)) lista.push({ valor: pagamento.valor, mes: pagamento.data.slice(0, 7), aPagar: false, numeroPedido: pagamento.numeroPedido })
  for (const saldo of saldosDosPedidos(base, obraId)) {
    if (saldo.aPagar <= 0.004) continue
    const mesDaAprovacao = (saldo.pedido.decididoEm ?? saldo.pedido.criadoEm).slice(0, 7)
    const plano = planoDoPedido(base, obraId, saldo.pedido.numero)
    if (!plano) {
      lista.push({ valor: saldo.aPagar, mes: mesDaAprovacao, aPagar: true, numeroPedido: saldo.pedido.numero })
      continue
    }
    const primeiraEntrega = base.recebimentos.filter((item) => item.obraId === obraId && item.numeroPedido === saldo.pedido.numero && item.tipo === 'entrega').map((item) => item.data).sort()[0]
    let restante = saldo.aPagar
    for (const linha of parcelasDoPlano(base, plano, '2000-01-01')) {
      const valor = Math.min(restante, linha.falta)
      if (valor <= 0.004) continue
      restante = Math.round((restante - valor) * 100) / 100
      const mes = linha.parcela.naEntrega || !linha.parcela.data ? (primeiraEntrega ?? saldo.pedido.decididoEm ?? saldo.pedido.criadoEm).slice(0, 7) : linha.parcela.data.slice(0, 7)
      lista.push({ valor, mes, aPagar: true, numeroPedido: saldo.pedido.numero })
    }
    if (restante > 0.004) lista.push({ valor: restante, mes: mesDaAprovacao, aPagar: true, numeroPedido: saldo.pedido.numero })
  }
  return lista
}
