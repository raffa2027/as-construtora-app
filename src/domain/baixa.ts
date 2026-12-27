import { parcelasDeCompraParaPagar, planoDoPedido } from '@/domain/condicoesPagamento'
import { formatarMoeda } from '@/domain/datas'
import { diasParaOPrazo, excluirPagamentoEmpreitada, parcelasDeEmpreitadaParaPagar, podePagarEmpreitada, registrarPagamentoEmpreitada, tituloDoContrato, type SituacaoParcela } from '@/domain/empreitadas'
import { excluirGratificacao, excluirPagamentoServico, podeGerirEquipeTecnica, nomeDoContratadoServico, parcelasDeServicoParaPagar, registrarPagamentoServico, ROTULO_FUNCAO, tituloDoContratoServico } from '@/domain/equipeTecnica'
import type { Resultado } from '@/domain/operacoes'
import { comprasAPagarNaEntrega, excluirPagamentoCompra, podePagarCompra, registrarPagamentoCompra, saldosDosPedidos } from '@/domain/pagamentosCompra'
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

export type PagamentoRealizado = {
  chave: string
  tipo: ContaDeContrato['tipo']
  titulo: string
  /** "Parcela 2", "Valor do contrato", "Pedido" ou "Pagamento avulso". */
  parcela: string
  documento: string
  obraId: string
  rota: string
  data: string
  valor: number
  observacao: string
  comprovantes: number
  /** A conta bancária que pagou; vazio se não foi registrada. */
  conta: string
  /** Valor combinado da conta que este pagamento quita (no todo ou em parte). Zero no pagamento avulso. */
  total: number
  /** O que ainda falta hoje nessa conta. */
  falta: number
  /** Nulo quando um pagamento só quitou a conta, ou no avulso. */
  situacao: string | null
}

type Lancamento = { id: string; conta: string; tipo: ContaDeContrato['tipo']; titulo: string; parcela: string; documento: string; obraId: string; rota: string; data: string; valor: number; observacao: string; comprovantes: number; banco: string; criadoEm: string; total: number; falta: number }

/** Todo pagamento feito em contrato ou pedido, inclusive o que pagou só parte, do mais novo para o mais antigo. */
export function pagamentosRealizados(base: BaseDados, usuarioId: string, hoje: string): PagamentoRealizado[] {
  const contas = new Map(contasDeContrato(base, usuarioId, hoje).map((item) => [item.chave, item]))
  const lancamentos: Lancamento[] = []
  const lancar = (conta: string, pagamento: { id: string; data: string; valor: number; observacao: string; anexos: unknown[]; criadoEm: string; contaPaga?: string }, dados: Pick<Lancamento, 'tipo' | 'titulo' | 'documento' | 'obraId' | 'rota'>, reserva?: { parcela: string; total: number; falta: number }) => {
    const achada = contas.get(conta)
    lancamentos.push({
      ...dados, id: pagamento.id, conta: achada || reserva ? conta : '', parcela: achada?.parcela ?? reserva?.parcela ?? 'Pagamento avulso',
      total: achada?.valor ?? reserva?.total ?? 0, falta: achada?.falta ?? reserva?.falta ?? 0,
      data: pagamento.data, valor: pagamento.valor, observacao: pagamento.observacao, comprovantes: pagamento.anexos.length, banco: pagamento.contaPaga ?? '', criadoEm: pagamento.criadoEm,
    })
  }

  // Quem pode pagar um contrato de equipe é quem vê as parcelas dele.
  const equipes = new Set(parcelasDeServicoParaPagar(base, usuarioId, hoje).map((item) => item.contrato.id))
  for (const contrato of base.contratosServico.filter((item) => equipes.has(item.id))) {
    const dados = { tipo: 'equipe técnica' as const, titulo: `${nomeDoContratadoServico(base, contrato)} · ${ROTULO_FUNCAO[contrato.funcao]}`, documento: tituloDoContratoServico(contrato.numero), obraId: contrato.obraId, rota: `/andamento/${contrato.obraId}/equipe/${contrato.id}` }
    for (const pagamento of contrato.pagamentos) lancar(`servico-${contrato.id}-${pagamento.parcelaId}`, pagamento, dados)
  }

  for (const pagamento of base.pagamentosEmpreitada) {
    const contrato = base.contratosEmpreitada.find((item) => item.id === pagamento.contratoId)
    if (!contrato || !podePagarEmpreitada(base, usuarioId, contrato.obraId)) continue
    const dados = { tipo: 'empreitada' as const, titulo: `${nomeDe(base, contrato.empreiteiroId, 'Empreiteiro')} · ${contrato.atividade}`, documento: tituloDoContrato(contrato.numero), obraId: contrato.obraId, rota: rotaDaEmpreitada(contrato) }
    lancar(contrato.parcelas.length === 0 ? `empreitada-${contrato.id}-unica` : `empreitada-${contrato.id}-${pagamento.parcelaId}`, pagamento, dados)
  }

  // A gratificação fica fora do valor contratado, mas o dinheiro sai do caixa como qualquer pagamento.
  if (podeGerirEquipeTecnica(base, usuarioId)) {
    for (const contrato of base.contratosServico) {
      const dados = { tipo: 'equipe técnica' as const, titulo: `${nomeDoContratadoServico(base, contrato)} · ${ROTULO_FUNCAO[contrato.funcao]}`, documento: tituloDoContratoServico(contrato.numero), obraId: contrato.obraId, rota: `/andamento/${contrato.obraId}/equipe/${contrato.id}` }
      for (const item of contrato.gratificacoes) lancar(`gratificacao-${item.id}`, { ...item, observacao: item.motivo }, dados, { parcela: 'Gratificação', total: item.valor, falta: 0 })
    }
  }

  const saldos = saldosDosPedidos(base)
  for (const pagamento of base.pagamentosCompra) {
    if (!podePagarCompra(base, usuarioId, pagamento.obraId)) continue
    const saldo = saldos.find((item) => item.pedido.obraId === pagamento.obraId && item.pedido.numero === pagamento.numeroPedido)
    if (!saldo) continue
    const plano = planoDoPedido(base, pagamento.obraId, pagamento.numeroPedido)
    const dados = { tipo: 'material' as const, titulo: `${nomeDe(base, saldo.pedido.fornecedorId ?? '', 'Fornecedor')} · ${tituloDoPedido(pagamento.numeroPedido)}`, documento: tituloDoPedido(pagamento.numeroPedido), obraId: pagamento.obraId, rota: `/andamento/${pagamento.obraId}/compras/${saldo.pedido.id}` }
    // Sem combinado, a conta é o pedido inteiro.
    if (plano) lancar(`compra-${plano.id}-${pagamento.parcelaId}`, pagamento, dados)
    else lancar(`pedido-${saldo.pedido.id}`, pagamento, dados, { parcela: 'Pedido', total: saldo.total, falta: saldo.aPagar })
  }

  const antigoPrimeiro = [...lancamentos].sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm))
  const acumulado = new Map<string, { quantos: number; soma: number }>()
  return antigoPrimeiro.map((item): PagamentoRealizado => {
    let situacao: string | null = null
    if (item.conta) {
      const antes = acumulado.get(item.conta) ?? { quantos: 0, soma: 0 }
      const agora = { quantos: antes.quantos + 1, soma: arredondar(antes.soma + item.valor) }
      acumulado.set(item.conta, agora)
      const quitou = agora.soma >= item.total - 0.004
      if (!quitou) situacao = `Pagamento parcial · ${agora.quantos}º pagamento`
      else if (agora.quantos > 1) situacao = 'Quitação'
    }
    return {
      chave: `${item.conta.startsWith('gratificacao-') ? 'gratificacao' : item.tipo}|${item.id}`, tipo: item.tipo, titulo: item.titulo, parcela: item.parcela, documento: item.documento, obraId: item.obraId, rota: item.rota,
      data: item.data, valor: item.valor, observacao: item.observacao, comprovantes: item.comprovantes, conta: item.banco, total: item.total, falta: item.falta, situacao,
    }
  }).reverse()
}

/** Apaga um pagamento; o que ele cobria volta a ficar em aberto. */
export function desfazerPagamento(base: BaseDados, usuarioId: string, chave: string): Resultado {
  const [tipo, id = ''] = chave.split('|')
  if (tipo === 'empreitada') return excluirPagamentoEmpreitada(base, usuarioId, id)
  if (tipo === 'material') return excluirPagamentoCompra(base, usuarioId, id)
  if (tipo === 'gratificacao') {
    const dono = base.contratosServico.find((item) => item.gratificacoes.some((gratificacao) => gratificacao.id === id))
    return dono ? excluirGratificacao(base, usuarioId, dono.id, id) : { ok: false, erro: 'Gratificação não encontrada.' }
  }
  const contrato = base.contratosServico.find((item) => item.pagamentos.some((pagamento) => pagamento.id === id))
  return contrato ? excluirPagamentoServico(base, usuarioId, contrato.id, id) : { ok: false, erro: 'Pagamento não encontrado.' }
}
