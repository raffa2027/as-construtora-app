import { parcelasDeCompraParaPagar } from '@/domain/condicoesPagamento'
import { formatarMoeda } from '@/domain/datas'
import {
  desfazerBaixaDaParcelaDeEmpreitada, diasParaOPrazo, parcelasDeEmpreitadaParaPagar, podePagarEmpreitada,
  registrarPagamentoEmpreitada, SO_ADMIN_PAGA_EMPREITADA, tituloDoContrato, type SituacaoParcela,
} from '@/domain/empreitadas'
import { desfazerBaixaDaParcelaDeServico, nomeDoContratadoServico, parcelasDeServicoParaPagar, registrarPagamentoServico, ROTULO_FUNCAO, tituloDoContratoServico } from '@/domain/equipeTecnica'
import type { Resultado } from '@/domain/operacoes'
import { comprasAPagarNaEntrega, desfazerBaixaDaParcelaDeCompra, registrarPagamentoCompra } from '@/domain/pagamentosCompra'
import { nomeDaPessoa, tituloDoPedido } from '@/domain/pedidos'
import type { ArquivoRevisao, BaseDados, ContratoEmpreitada, Relogio } from '@/domain/tipos'

/**
 * As contas que nascem de um contrato ou pedido (empreitada, equipe técnica e material), num formato só.
 * O pagamento delas é registrado em Contas a pagar, com data, valor, observação e comprovante.
 */
export type ContaDeContrato = {
  chave: string
  tipo: 'empreitada' | 'equipe técnica' | 'material'
  /** "Fulano · Alvenaria" */
  titulo: string
  /** "Parcela 2", "Valor do contrato" ou "Na entrega". */
  parcela: string
  /** "Contrato 1" ou "Pedido 12". */
  documento: string
  obraId: string
  /** Tela do contrato ou do pedido. */
  rota: string
  /** aaaa-mm-dd; vazio quando vence na entrega. */
  data: string
  valor: number
  pago: number
  falta: number
  situacao: SituacaoParcela
  dias: number
  naEntrega: boolean
  /** Data do último pagamento (aaaa-mm-dd); vazio se não houve. */
  pagoEm: string
}

export type EntradaBaixa = { data: string; valor: number; observacao: string; anexos?: ArquivoRevisao[] }

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
const ultimaData = (datas: string[]) => datas.sort().at(-1) ?? ''

function nomeDe(base: BaseDados, pessoaId: string, reserva: string) {
  const pessoa = base.pessoas.find((item) => item.id === pessoaId)
  return pessoa ? nomeDaPessoa(pessoa) : reserva
}

const rotaDaEmpreitada = (contrato: ContratoEmpreitada) => `/andamento/${contrato.obraId}/mao-de-obra/contrato/${contrato.id}`

/** Empreitada sem combinado de parcelas: uma conta só, que vence na data final (ou, sem ela, na de início). */
function empreitadasSemParcelas(base: BaseDados, usuarioId: string, hoje: string): ContaDeContrato[] {
  return base.contratosEmpreitada
    .filter((contrato) => contrato.situacao === 'aprovado' && contrato.parcelas.length === 0 && podePagarEmpreitada(base, usuarioId, contrato.obraId))
    .map((contrato) => {
      const pagamentos = base.pagamentosEmpreitada.filter((item) => item.contratoId === contrato.id)
      const pago = arredondar(pagamentos.reduce((soma, item) => soma + item.valor, 0))
      const falta = Math.max(0, arredondar(contrato.valor - pago))
      const data = contrato.dataFim || contrato.data
      const dias = diasParaOPrazo(data, hoje)
      return {
        chave: `empreitada-${contrato.id}-unica`, tipo: 'empreitada' as const, titulo: `${nomeDe(base, contrato.empreiteiroId, 'Empreiteiro')} · ${contrato.atividade}`,
        parcela: 'Valor do contrato', documento: tituloDoContrato(contrato.numero), obraId: contrato.obraId, rota: rotaDaEmpreitada(contrato),
        data, valor: contrato.valor, pago, falta, situacao: falta <= 0.004 ? 'paga' : dias < 0 ? 'atrasada' : pago > 0 ? 'parcial' : 'a_pagar',
        dias, naEntrega: false, pagoEm: ultimaData(pagamentos.map((item) => item.data)),
      }
    })
}

/** Parcelas (pagas e em aberto) dos contratos e pedidos, mais as empreitadas sem parcelas. Cada um só vê o que pode pagar. */
export function contasDeContrato(base: BaseDados, usuarioId: string, hoje: string): ContaDeContrato[] {
  return [
    ...parcelasDeServicoParaPagar(base, usuarioId, hoje).map((item): ContaDeContrato => {
      const pagamentos = item.contrato.pagamentos.filter((pagamento) => pagamento.parcelaId === item.parcela.id)
      return {
        chave: `servico-${item.contrato.id}-${item.parcela.id}`, tipo: 'equipe técnica', titulo: `${nomeDoContratadoServico(base, item.contrato)} · ${ROTULO_FUNCAO[item.contrato.funcao]}`,
        parcela: item.parcela.rotulo, documento: tituloDoContratoServico(item.contrato.numero), obraId: item.contrato.obraId, rota: `/andamento/${item.contrato.obraId}/equipe/${item.contrato.id}`,
        data: item.parcela.data, valor: item.parcela.valor, pago: item.pago, falta: item.falta, situacao: item.situacao, dias: item.dias, naEntrega: false,
        pagoEm: ultimaData(pagamentos.map((pagamento) => pagamento.data)),
      }
    }),
    ...parcelasDeEmpreitadaParaPagar(base, usuarioId, hoje).map((item): ContaDeContrato => ({
      chave: `empreitada-${item.contrato.id}-${item.parcela.id}`, tipo: 'empreitada', titulo: `${nomeDe(base, item.contrato.empreiteiroId, 'Empreiteiro')} · ${item.contrato.atividade}`,
      parcela: item.parcela.rotulo, documento: tituloDoContrato(item.contrato.numero), obraId: item.contrato.obraId, rota: rotaDaEmpreitada(item.contrato),
      data: item.parcela.data, valor: item.parcela.valor, pago: item.pago, falta: item.falta, situacao: item.situacao, dias: item.dias, naEntrega: false,
      pagoEm: ultimaData(base.pagamentosEmpreitada.filter((pagamento) => pagamento.contratoId === item.contrato.id && pagamento.parcelaId === item.parcela.id).map((pagamento) => pagamento.data)),
    })),
    ...empreitadasSemParcelas(base, usuarioId, hoje),
    ...parcelasDeCompraParaPagar(base, usuarioId, hoje).map((item): ContaDeContrato => ({
      chave: `compra-${item.plano.id}-${item.parcela.id}`, tipo: 'material', titulo: `${nomeDe(base, item.pedido.fornecedorId ?? '', 'Fornecedor')} · ${tituloDoPedido(item.plano.numeroPedido)}`,
      parcela: item.parcela.rotulo, documento: tituloDoPedido(item.plano.numeroPedido), obraId: item.plano.obraId, rota: `/andamento/${item.plano.obraId}/compras/${item.pedido.id}`,
      data: item.parcela.data, valor: item.parcela.valor, pago: item.pago, falta: item.falta, situacao: item.situacao, dias: item.dias, naEntrega: Boolean(item.parcela.naEntrega),
      // Pagamento sem parcela (anterior ao combinado) quita na ordem: vale a data do último pagamento do pedido.
      pagoEm: ultimaData(base.pagamentosCompra.filter((pagamento) => pagamento.obraId === item.plano.obraId && pagamento.numeroPedido === item.plano.numeroPedido && (pagamento.parcelaId === item.parcela.id || !pagamento.parcelaId)).map((pagamento) => pagamento.data)),
    })),
  ]
}

/** Material já recebido e não pago, de pedido sem combinado: não tem vencimento. */
export function contasNaEntrega(base: BaseDados, usuarioId: string): ContaDeContrato[] {
  return comprasAPagarNaEntrega(base, usuarioId).map((item) => ({
    chave: `entrega-${item.pedido.id}`, tipo: 'material', titulo: `${nomeDe(base, item.pedido.fornecedorId ?? '', 'Fornecedor')} · ${tituloDoPedido(item.pedido.numero)}`,
    parcela: 'Na entrega', documento: tituloDoPedido(item.pedido.numero), obraId: item.pedido.obraId, rota: `/andamento/${item.pedido.obraId}/compras/${item.pedido.id}`,
    data: '', valor: item.recebido, pago: item.pago, falta: item.aPagarNaEntrega, situacao: item.pago > 0 ? 'parcial' : 'a_pagar', dias: 0, naEntrega: true, pagoEm: '',
  }))
}

export function contaParaBaixa(base: BaseDados, usuarioId: string, chave: string, hoje: string): ContaDeContrato | undefined {
  return [...contasDeContrato(base, usuarioId, hoje), ...contasNaEntrega(base, usuarioId)].find((item) => item.chave === chave)
}

/** Registra o pagamento de uma conta, inteiro ou em parte, sem passar do que falta nela. */
export function registrarBaixa(base: BaseDados, usuarioId: string, chave: string, entrada: EntradaBaixa, relogio: Relogio): Resultado {
  const conta = contaParaBaixa(base, usuarioId, chave, relogio.agora().slice(0, 10))
  if (!conta) return { ok: false, erro: 'Conta não encontrada.' }
  if (conta.falta <= 0.004) return { ok: false, erro: 'Esta conta já está paga.' }
  if (arredondar(entrada.valor) > conta.falta + 0.004) {
    return { ok: false, erro: `Este pagamento passa do que falta nesta conta. Falta ${formatarMoeda(conta.falta)}.`, erros: { valor: 'Acima do que falta.' } }
  }

  if (chave.startsWith('servico-')) {
    for (const contrato of base.contratosServico) {
      const parcela = contrato.parcelas.find((item) => chave === `servico-${contrato.id}-${item.id}`)
      if (parcela) return registrarPagamentoServico(base, usuarioId, contrato.id, { ...entrada, parcelaId: parcela.id }, relogio)
    }
  }
  if (chave.startsWith('empreitada-')) {
    for (const contrato of base.contratosEmpreitada) {
      const unica = chave === `empreitada-${contrato.id}-unica`
      const parcela = contrato.parcelas.find((item) => chave === `empreitada-${contrato.id}-${item.id}`)
      if (unica || parcela) return registrarPagamentoEmpreitada(base, usuarioId, contrato.obraId, { ...entrada, contratoId: contrato.id, parcelaId: parcela?.id ?? null }, relogio)
    }
  }
  if (chave.startsWith('compra-')) {
    for (const plano of base.planosPagamentoCompra) {
      const parcela = plano.parcelas.find((item) => chave === `compra-${plano.id}-${item.id}`)
      if (parcela) return registrarPagamentoCompra(base, usuarioId, plano.obraId, plano.numeroPedido, { ...entrada, tipo: 'parcela', parcelaId: parcela.id }, relogio)
    }
  }
  if (chave.startsWith('entrega-')) {
    const saldo = comprasAPagarNaEntrega(base, usuarioId).find((item) => chave === `entrega-${item.pedido.id}`)
    if (saldo) return registrarPagamentoCompra(base, usuarioId, saldo.pedido.obraId, saldo.pedido.numero, { ...entrada, tipo: 'contra_entrega' }, relogio)
  }
  return { ok: false, erro: 'Conta não encontrada.' }
}

/** Apaga o pagamento registrado na conta, que volta a ficar em aberto. */
export function desfazerBaixaDeContrato(base: BaseDados, usuarioId: string, chave: string): Resultado {
  for (const contrato of base.contratosServico) {
    const parcela = contrato.parcelas.find((item) => chave === `servico-${contrato.id}-${item.id}`)
    if (parcela) return desfazerBaixaDaParcelaDeServico(base, usuarioId, contrato.id, parcela.id)
  }
  for (const contrato of base.contratosEmpreitada) {
    if (chave === `empreitada-${contrato.id}-unica`) {
      if (!podePagarEmpreitada(base, usuarioId, contrato.obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
      if (!base.pagamentosEmpreitada.some((item) => item.contratoId === contrato.id)) return { ok: false, erro: 'Este contrato não tem pagamento.' }
      return { ok: true, base: { ...base, pagamentosEmpreitada: base.pagamentosEmpreitada.filter((item) => item.contratoId !== contrato.id) } }
    }
    const parcela = contrato.parcelas.find((item) => chave === `empreitada-${contrato.id}-${item.id}`)
    if (parcela) return desfazerBaixaDaParcelaDeEmpreitada(base, usuarioId, contrato.id, parcela.id)
  }
  for (const plano of base.planosPagamentoCompra) {
    const parcela = plano.parcelas.find((item) => chave === `compra-${plano.id}-${item.id}`)
    if (parcela) return desfazerBaixaDaParcelaDeCompra(base, usuarioId, plano.obraId, plano.numeroPedido, parcela.id)
  }
  return { ok: false, erro: 'Conta não encontrada.' }
}
