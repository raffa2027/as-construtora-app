import { formatarMoeda } from '@/domain/datas'
import { somarDias } from '@/domain/avanco'
import { diasParaOPrazo, type LinhaDeParcela, type SituacaoParcela } from '@/domain/empreitadas'
import type { Resultado } from '@/domain/operacoes'
import { gruposDePedidos, podeAprovarPedido, totaisDoPedido } from '@/domain/pedidos'
import { dataValida, situacaoDoRecebimento } from '@/domain/recebimentos'
import type { BaseDados, CondicaoPagamento, PagamentoPrevisto, ParcelaDeCompra, PedidoCompra, PlanoPagamentoCompra, Relogio, VencimentoDaParcelaCompra } from '@/domain/tipos'

/**
 * Condições de pagamento ao fornecedor. O administrador cadastra os modelos (quantas parcelas e quando cada uma vence); no pedido aprovado
 * ele escolhe um modelo, o app divide o total e ele ajusta data e valor de cada parcela. Parcela "na entrega" vence quando o material chega.
 */

export const SO_ADMIN_CONDICOES = 'Só o administrador cadastra as condições de pagamento.'
export const SO_ADMIN_COMBINA = 'Só o administrador combina o pagamento do pedido.'
export const MAXIMO_DE_PARCELAS = 12

export const CONDICOES_INICIAIS: CondicaoPagamento[] = [
  { id: 'cp-a-vista', nome: 'À vista', parcelas: [{ tipo: 'aprovacao', dias: 0 }] },
  { id: 'cp-contra-entrega', nome: 'Contra a entrega', parcelas: [{ tipo: 'entrega', dias: 0 }] },
  { id: 'cp-sinal-entrega', nome: 'Sinal + contra a entrega', parcelas: [{ tipo: 'aprovacao', dias: 0 }, { tipo: 'entrega', dias: 0 }] },
]

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
const semAcento = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')

export const ROTULO_VENCIMENTO: Record<VencimentoDaParcelaCompra['tipo'], string> = { aprovacao: 'Na aprovação (sinal ou à vista)', entrega: 'Na entrega', dias: 'Dias depois da aprovação' }

export function textoDoVencimento(vencimento: VencimentoDaParcelaCompra): string {
  if (vencimento.tipo === 'aprovacao') return 'na aprovação'
  if (vencimento.tipo === 'entrega') return 'na entrega'
  return `${vencimento.dias} ${vencimento.dias === 1 ? 'dia' : 'dias'} depois da aprovação`
}

/** A forma curta de uma condição, para ler de relance: "Sinal / 30 / 60 / 90 dias", "Sinal / Entrega", "À vista". */
export function resumoDaCondicao(condicao: CondicaoPagamento): string {
  const { parcelas } = condicao
  if (parcelas.length === 1) return parcelas[0]!.tipo === 'entrega' ? 'Na entrega' : 'À vista'
  return parcelas.map((parcela, i) => {
    if (parcela.tipo === 'aprovacao') return i === 0 ? 'Sinal' : 'Aprovação'
    if (parcela.tipo === 'entrega') return 'Entrega'
    // "dias" só no último número de uma sequência.
    if (parcelas[i + 1]?.tipo === 'dias') return String(parcela.dias)
    return `${parcela.dias} ${parcela.dias === 1 ? 'dia' : 'dias'}`
  }).join(' / ')
}

function rotuloDaParcela(vencimento: VencimentoDaParcelaCompra, posicao: number, quantidade: number): string {
  if (vencimento.tipo === 'aprovacao') return quantidade === 1 ? 'À vista' : posicao === 0 ? 'Sinal' : `Parcela ${posicao + 1}`
  if (vencimento.tipo === 'entrega') return 'Na entrega'
  return `${vencimento.dias} ${vencimento.dias === 1 ? 'dia' : 'dias'}`
}

export function podeGerirCondicoes(base: BaseDados, usuarioId: string): boolean {
  return Boolean(base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral)
}

export type EntradaCondicao = { id?: string; nome: string; parcelas: VencimentoDaParcelaCompra[] }

export function salvarCondicaoPagamento(base: BaseDados, autorId: string, entrada: EntradaCondicao, relogio: Relogio): Resultado {
  if (!podeGerirCondicoes(base, autorId)) return { ok: false, erro: SO_ADMIN_CONDICOES }
  const nome = entrada.nome.trim()
  const erros: Record<string, string> = {}
  if (!nome) erros.nome = 'Dê um nome à condição.'
  else if (base.condicoesPagamento.some((item) => item.id !== entrada.id && semAcento(item.nome) === semAcento(nome))) erros.nome = 'Já existe uma condição com esse nome.'
  if (entrada.parcelas.length < 1 || entrada.parcelas.length > MAXIMO_DE_PARCELAS) erros.parcelas = `Informe de 1 a ${MAXIMO_DE_PARCELAS} parcelas.`
  else if (entrada.parcelas.some((item) => !['aprovacao', 'entrega', 'dias'].includes(item.tipo))) erros.parcelas = 'Escolha quando cada parcela vence.'
  else if (entrada.parcelas.some((item) => item.tipo === 'dias' && (!Number.isInteger(item.dias) || item.dias < 0 || item.dias > 365))) erros.parcelas = 'Os dias devem ficar entre 0 e 365.'
  else if (entrada.parcelas.length === 1 && entrada.parcelas[0]!.tipo === 'dias') erros.parcelas = 'Com uma parcela só, escolha à vista (na aprovação) ou na entrega.'
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const limpas = entrada.parcelas.map((item): VencimentoDaParcelaCompra => ({ tipo: item.tipo, dias: item.tipo === 'dias' ? item.dias : 0 }))
  if (entrada.id) {
    if (!base.condicoesPagamento.some((item) => item.id === entrada.id)) return { ok: false, erro: 'Condição não encontrada.' }
    return { ok: true, id: entrada.id, base: { ...base, condicoesPagamento: base.condicoesPagamento.map((item) => (item.id === entrada.id ? { id: item.id, nome, parcelas: limpas } : item)) } }
  }
  const id = relogio.novoId()
  return { ok: true, id, base: { ...base, condicoesPagamento: [...base.condicoesPagamento, { id, nome, parcelas: limpas }] } }
}

export function excluirCondicaoPagamento(base: BaseDados, autorId: string, id: string): Resultado {
  if (!podeGerirCondicoes(base, autorId)) return { ok: false, erro: SO_ADMIN_CONDICOES }
  if (!base.condicoesPagamento.some((item) => item.id === id)) return { ok: false, erro: 'Condição não encontrada.' }
  // Os pedidos que já usaram a condição guardam as próprias parcelas e o nome, então nada muda neles.
  return { ok: true, base: { ...base, condicoesPagamento: base.condicoesPagamento.filter((item) => item.id !== id) } }
}

/** Divide o total em partes iguais, em centavos; a última absorve a diferença. */
export function dividirIgualmente(total: number, quantidade: number): number[] {
  if (!(total > 0) || quantidade < 1) return []
  const cada = Math.floor((total / quantidade) * 100) / 100
  return Array.from({ length: quantidade }, (_, i) => (i === quantidade - 1 ? arredondar(total - cada * (quantidade - 1)) : cada))
}

/**
 * Valores das parcelas quando uma parte foi fixada (digitada ou paga) e o resto acompanha o total.
 * `fixos`: o valor de cada parcela fixada, nulo nas livres. As livres dividem igualmente o que falta.
 * Se o que foi fixado já alcança o total, as livres ficam com o valor de `reserva`, para não zerar nem ficar negativas.
 */
export function completarParcelas(total: number, fixos: (number | null)[], reserva: number[]): number[] {
  const livres = fixos.filter((valor) => valor === null).length
  const resto = arredondar(total - fixos.reduce<number>((soma, valor) => soma + (valor ?? 0), 0))
  const partes = resto >= livres * 0.01 ? dividirIgualmente(resto, livres) : []
  let proxima = 0
  return fixos.map((valor, indice) => valor ?? partes[proxima++] ?? reserva[indice] ?? 0)
}

/**
 * Parcelas que continuam com o valor digitado depois que `id` é digitado. Precisa sobrar ao menos outra parcela livre
 * para acompanhar: se não sobrar, a digitada há mais tempo volta a ser automática. `travadas` (pagas) nunca são livres.
 */
export function digitadasDepoisDe(ordem: string[], id: string, ids: string[], travadas: string[] = []): string[] {
  const nova = [...ordem.filter((item) => item !== id && ids.includes(item) && !travadas.includes(item)), id]
  const temLivre = () => ids.some((item) => !nova.includes(item) && !travadas.includes(item))
  while (nova.length > 1 && !temLivre()) nova.shift()
  return nova
}

export function planoDoPedido(base: Pick<BaseDados, 'planosPagamentoCompra'>, obraId: string, numero: number): PlanoPagamentoCompra | undefined {
  return base.planosPagamentoCompra.find((item) => item.obraId === obraId && item.numeroPedido === numero)
}

function pedidoVigente(base: BaseDados, obraId: string, numero: number): PedidoCompra | undefined {
  return gruposDePedidos(base, obraId).find((grupo) => grupo.numero === numero)?.vigente ?? undefined
}

function totalDoPedido(base: BaseDados, pedido: PedidoCompra): number {
  const situacao = situacaoDoRecebimento(base, pedido)
  return situacao.estado === 'encerrado' ? situacao.valorRecebido : totaisDoPedido(pedido).total
}

/** Escolhe a condição no pedido aprovado: divide o total igualmente e calcula as datas a partir da aprovação. Refaz o combinado se já havia um sem pagamento ligado. */
export function aplicarCondicaoAoPedido(base: BaseDados, autorId: string, obraId: string, numero: number, condicaoId: string, relogio: Relogio): Resultado {
  if (!podeAprovarPedido(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_COMBINA }
  const pedido = pedidoVigente(base, obraId, numero)
  if (!pedido) return { ok: false, erro: 'Só um pedido aprovado recebe condição de pagamento.' }
  const condicao = base.condicoesPagamento.find((item) => item.id === condicaoId)
  if (!condicao) return { ok: false, erro: 'Escolha a condição de pagamento.', erros: { condicao: 'Escolha a condição.' } }
  const atual = planoDoPedido(base, obraId, numero)
  if (atual && base.pagamentosCompra.some((item) => item.obraId === obraId && item.numeroPedido === numero && item.parcelaId)) {
    return { ok: false, erro: 'Já há pagamento ligado a uma parcela. Ajuste as parcelas à mão em vez de refazer pela condição.' }
  }
  const total = totalDoPedido(base, pedido)
  if (!(total > 0)) return { ok: false, erro: 'O pedido ainda não tem valor para dividir.' }
  const parcelas = parcelasDaCondicao(condicao, total, (pedido.decididoEm ?? pedido.criadoEm).slice(0, 10), () => relogio.novoId())
  const plano: PlanoPagamentoCompra = { id: atual?.id ?? relogio.novoId(), obraId, numeroPedido: numero, condicaoNome: condicao.nome, parcelas }
  const planos = atual ? base.planosPagamentoCompra.map((item) => (item.id === atual.id ? plano : item)) : [...base.planosPagamentoCompra, plano]
  return { ok: true, id: plano.id, base: { ...base, planosPagamentoCompra: planos } }
}

/** As parcelas de uma condição sem o valor: rótulo, se vence na entrega e a data (a partir de `dataBase`). */
export function esqueletoDaCondicao(condicao: CondicaoPagamento, dataBase: string, novoId: () => string): Omit<ParcelaDeCompra, 'valor'>[] {
  return condicao.parcelas.map((vencimento, i) => ({
    id: novoId(), rotulo: rotuloDaParcela(vencimento, i, condicao.parcelas.length),
    data: vencimento.tipo === 'entrega' ? '' : somarDias(dataBase, vencimento.tipo === 'dias' ? vencimento.dias : 0), naEntrega: vencimento.tipo === 'entrega',
  }))
}

/** A condição aplicada ao total: parcelas com valores iguais (a última absorve os centavos) e datas a partir de `dataBase`. */
export function parcelasDaCondicao(condicao: CondicaoPagamento, total: number, dataBase: string, novoId: () => string): ParcelaDeCompra[] {
  const valores = dividirIgualmente(total, condicao.parcelas.length)
  return esqueletoDaCondicao(condicao, dataBase, novoId).map((parcela, i) => ({ ...parcela, valor: valores[i] ?? 0 }))
}

/** O pagamento previsto de um pedido pela condição escolhida. */
export function pagamentoDaCondicao(condicao: CondicaoPagamento, total: number, dataBase: string, novoId: () => string): PagamentoPrevisto {
  return { condicaoNome: condicao.nome, parcelas: parcelasDaCondicao(condicao, total, dataBase, novoId) }
}

export type EdicaoDeParcela = { id: string; valor: number; data: string }

/** Grava os ajustes de data e valor. A soma precisa fechar o total do pedido e uma parcela não fica abaixo do que já foi pago nela. */
export function ajustarParcelasDoPedido(base: BaseDados, autorId: string, obraId: string, numero: number, edicoes: EdicaoDeParcela[]): Resultado {
  if (!podeAprovarPedido(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_COMBINA }
  const plano = planoDoPedido(base, obraId, numero)
  const pedido = pedidoVigente(base, obraId, numero)
  if (!plano || !pedido) return { ok: false, erro: 'Este pedido ainda não tem combinado de pagamento.' }
  const erros: Record<string, string> = {}
  const novas = plano.parcelas.map((parcela): ParcelaDeCompra => {
    const edicao = edicoes.find((item) => item.id === parcela.id)
    if (!edicao) return parcela
    if (!Number.isFinite(edicao.valor) || !(edicao.valor > 0)) erros[parcela.id] = `${parcela.rotulo}: informe o valor.`
    else if (!parcela.naEntrega && !dataValida(edicao.data)) erros[parcela.id] = `${parcela.rotulo}: informe uma data válida.`
    else if (edicao.valor < pagoDaParcela(base, plano, parcela.id) - 0.004) erros[parcela.id] = `${parcela.rotulo}: já tem ${formatarMoeda(pagoDaParcela(base, plano, parcela.id))} pagos.`
    return { ...parcela, valor: arredondar(edicao.valor), data: parcela.naEntrega ? '' : edicao.data }
  })
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const soma = arredondar(novas.reduce((total, item) => total + item.valor, 0))
  const total = totalDoPedido(base, pedido)
  if (Math.abs(soma - total) > 0.004) return { ok: false, erro: `As parcelas somam ${formatarMoeda(soma)} e o pedido ${formatarMoeda(total)}. Ajuste para fechar.`, erros: { parcelas: 'As parcelas não fecham o pedido.' } }
  return { ok: true, id: plano.id, base: { ...base, planosPagamentoCompra: base.planosPagamentoCompra.map((item) => (item.id === plano.id ? { ...plano, parcelas: novas } : item)) } }
}

export function removerCombinadoDoPedido(base: BaseDados, autorId: string, obraId: string, numero: number): Resultado {
  if (!podeAprovarPedido(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_COMBINA }
  const plano = planoDoPedido(base, obraId, numero)
  if (!plano) return { ok: false, erro: 'Este pedido não tem combinado de pagamento.' }
  if (base.pagamentosCompra.some((item) => item.obraId === obraId && item.numeroPedido === numero && item.parcelaId)) {
    return { ok: false, erro: 'Há pagamento ligado a uma parcela. Exclua esses pagamentos antes de remover o combinado.' }
  }
  return { ok: true, base: { ...base, planosPagamentoCompra: base.planosPagamentoCompra.filter((item) => item.id !== plano.id) } }
}

function pagoDaParcela(base: BaseDados, plano: PlanoPagamentoCompra, parcelaId: string): number {
  return arredondar(base.pagamentosCompra.filter((item) => item.obraId === plano.obraId && item.numeroPedido === plano.numeroPedido && item.parcelaId === parcelaId).reduce((soma, item) => soma + item.valor, 0))
}

export type LinhaDeParcelaDeCompra = Omit<LinhaDeParcela, 'parcela'> & { parcela: ParcelaDeCompra }

/**
 * As parcelas do combinado com quanto já foi pago em cada uma. O pagamento sem parcela (anterior ao combinado) abate as parcelas na ordem.
 * Parcela "na entrega" não tem data: conta como a pagar, sem atraso.
 */
export function parcelasDoPlano(base: BaseDados, plano: PlanoPagamentoCompra, hoje: string): LinhaDeParcelaDeCompra[] {
  let avulso = arredondar(base.pagamentosCompra.filter((item) => item.obraId === plano.obraId && item.numeroPedido === plano.numeroPedido && !item.parcelaId).reduce((soma, item) => soma + item.valor, 0))
  return plano.parcelas.map((parcela) => {
    const ligado = pagoDaParcela(base, plano, parcela.id)
    const abatido = Math.min(avulso, Math.max(0, arredondar(parcela.valor - ligado)))
    avulso = arredondar(avulso - abatido)
    const pago = arredondar(ligado + abatido)
    const falta = arredondar(parcela.valor - pago)
    const dias = parcela.naEntrega || !parcela.data ? 0 : diasParaOPrazo(parcela.data, hoje)
    const situacao: SituacaoParcela = falta <= 0.004 ? 'paga' : !parcela.naEntrega && dias < 0 ? 'atrasada' : pago > 0 ? 'parcial' : 'a_pagar'
    return { parcela, pago, falta, situacao, dias }
  })
}

export type ParcelaDeCompraParaPagar = LinhaDeParcelaDeCompra & { plano: PlanoPagamentoCompra; pedido: PedidoCompra }

function parcelasDoAdmin(base: BaseDados, usuarioId: string, hoje: string, soVencidasOuProximas: boolean): ParcelaDeCompraParaPagar[] {
  const lista: ParcelaDeCompraParaPagar[] = []
  for (const plano of base.planosPagamentoCompra) {
    if (!podeAprovarPedido(base, usuarioId, plano.obraId)) continue
    const pedido = pedidoVigente(base, plano.obraId, plano.numeroPedido)
    if (!pedido) continue
    const chegou = situacaoDoRecebimento(base, pedido).valorRecebido > 0
    for (const linha of parcelasDoPlano(base, plano, hoje)) {
      // Parcela na entrega só vence quando já chegou material.
      if (linha.parcela.naEntrega && linha.situacao !== 'paga' && !chegou) continue
      if (soVencidasOuProximas && (linha.situacao === 'paga' || (!linha.parcela.naEntrega && linha.dias > 3))) continue
      lista.push({ ...linha, plano, pedido })
    }
  }
  return lista
}

/** Todas as parcelas dos combinados (inclusive as pagas), para Contas a pagar. Só o administrador. */
export function parcelasDeCompraParaPagar(base: BaseDados, usuarioId: string, hoje: string): ParcelaDeCompraParaPagar[] {
  return parcelasDoAdmin(base, usuarioId, hoje, false)
}

/** Parcelas atrasadas, que vencem em até 3 dias ou já cobráveis na entrega. Só o administrador. */
export function parcelasDeCompraEmAtencao(base: BaseDados, usuarioId: string, hoje: string): ParcelaDeCompraParaPagar[] {
  return parcelasDoAdmin(base, usuarioId, hoje, true).sort((a, b) => a.dias - b.dias)
}

/** Pedidos com combinado de pagamento saem da lista antiga "pagar na entrega": suas parcelas aparecem em Contas a pagar. */
export function pedidoTemCombinado(base: Pick<BaseDados, 'planosPagamentoCompra'>, obraId: string, numero: number): boolean {
  return Boolean(planoDoPedido(base, obraId, numero))
}
