import { contasDeContrato, contasNaEntrega, pagamentosRealizados } from '@/domain/baixa'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { contaAPagar, contasAPagar, reembolsosPendentes, textoDoVencimento } from '@/domain/despesas'
import { diasParaOPrazo } from '@/domain/empreitadas'
import { semGritar } from '@/domain/nomes'
import type { BaseDados, Despesa } from '@/domain/tipos'
import { contasAReceber } from '@/domain/vendas'

export type AbaFinanceiro = 'pagar' | 'pagos' | 'receber' | 'recebidos' | 'reembolsar'

/** O que dá para fazer com a linha: cada origem tem a sua tela e a sua baixa. */
export type AlvoDaLinha =
  | { tipo: 'despesa'; despesaId: string; rota: string }
  /** O que a empresa devolve ao engenheiro que pagou do bolso. */
  | { tipo: 'reembolso'; despesaId: string; rota: string }
  | { tipo: 'contrato'; chave: string; rota: string; material: boolean }
  | { tipo: 'pagamento'; chave: string; rota: string; material: boolean; valor: number }
  | { tipo: 'venda'; vendaId: string; obraId: string; unidadeId: string; parcelaId: string | null }

export type LinhaFinanceira = {
  chave: string
  aba: AbaFinanceiro
  /** aaaa-mm-dd: o vencimento do que está em aberto, ou o dia do pagamento. Vazio quando não há data. */
  data: string
  /** Quem recebe, a descrição da despesa ou a unidade vendida. */
  nome: string
  /** Vazio nas contas da empresa. */
  obraId: string
  obra: string
  /** "Parcela 2", "Despesa", "Valor da Caixa"… */
  detalhe: string
  valor: number
  vencida: boolean
  /** Aparece sem abrir a linha: pagamento parcial. */
  nota: string
  /** Aparece ao abrir a linha. */
  mais: string
  alvo: AlvoDaLinha
}

const juntar = (partes: (string | undefined)[]) => partes.filter(Boolean).join(' · ')
const pagoPela = (conta: string | undefined) => (conta ? `conta: ${conta}` : '')

/** Tudo que há a pagar, pago, a reembolsar, a receber e recebido, num formato só. */
export function linhasDoFinanceiro(base: BaseDados, usuarioId: string, hoje: string): LinhaFinanceira[] {
  const nomeDaObra = (id: string | null) => (id ? semGritar(base.obras.find((item) => item.id === id)?.nome ?? '') : 'Empresa')
  const daDespesa = (despesa: Despesa, aba: AbaFinanceiro, data: string, mais: string, vencida = false): LinhaFinanceira => ({
    chave: `despesa-${despesa.id}`, aba, data, nome: despesa.descricao, obraId: despesa.obraId ?? '', obra: nomeDaObra(despesa.obraId), detalhe: 'Despesa',
    valor: despesa.valor, vencida, nota: '', mais: juntar([despesa.recebedor, mais]),
    alvo: { tipo: 'despesa', despesaId: despesa.id, rota: despesa.obraId ? `/andamento/${despesa.obraId}/despesas/${despesa.id}` : `/empresa/despesas/${despesa.id}` },
  })

  const doReembolso = (despesa: Despesa, aba: AbaFinanceiro, data: string, mais: string): LinhaFinanceira => {
    const linha = daDespesa(despesa, aba, data, mais)
    return { ...linha, chave: `reembolso-${despesa.id}`, detalhe: 'Reembolso', alvo: { tipo: 'reembolso', despesaId: despesa.id, rota: (linha.alvo as { rota: string }).rota } }
  }

  const contratos = [...contasDeContrato(base, usuarioId, hoje).filter((item) => item.situacao !== 'paga'), ...contasNaEntrega(base, usuarioId)]
  return [
    ...contasAPagar(base, usuarioId, hoje).map(({ despesa, dias }) => daDespesa(despesa, 'pagar', despesa.vencimento!, textoDoVencimento(dias), dias < 0)),
    ...contratos.map((item): LinhaFinanceira => ({
      chave: item.chave, aba: 'pagar', data: item.data, nome: item.titulo, obraId: item.obraId, obra: nomeDaObra(item.obraId), detalhe: item.parcela,
      valor: item.falta, vencida: item.situacao === 'atrasada',
      nota: item.pago > 0 ? `Parcial: pago ${formatarMoeda(item.pago)} de ${formatarMoeda(item.valor)}` : '',
      mais: juntar([item.documento, item.tipo, item.data ? textoDoVencimento(item.dias) : 'vence na entrega']),
      alvo: { tipo: 'contrato', chave: item.chave, rota: item.rota, material: item.tipo === 'material' },
    })),
    ...base.despesas.filter((item) => !contaAPagar(item) && item.vencimento)
      .map((despesa) => daDespesa(despesa, 'pagos', despesa.data, juntar([`vencia ${formatarDataIso(despesa.vencimento!)}`, pagoPela(despesa.contaPaga)]))),
    ...pagamentosRealizados(base, usuarioId, hoje).map((item): LinhaFinanceira => ({
      chave: item.chave, aba: 'pagos', data: item.data, nome: item.titulo, obraId: item.obraId, obra: nomeDaObra(item.obraId), detalhe: item.parcela,
      valor: item.valor, vencida: false,
      nota: item.situacao ? `${item.situacao} · de ${formatarMoeda(item.total)}, falta ${formatarMoeda(item.falta)}` : '',
      mais: juntar([item.documento, item.tipo, item.observacao, pagoPela(item.conta), item.comprovantes === 0 ? 'sem comprovante' : `${item.comprovantes} ${item.comprovantes === 1 ? 'comprovante' : 'comprovantes'}`]),
      alvo: { tipo: 'pagamento', chave: item.chave, rota: item.rota, material: item.tipo === 'material', valor: item.valor },
    })),
    ...reembolsosPendentes(base, usuarioId).map((despesa) => doReembolso(despesa, 'reembolsar', despesa.data, juntar([despesa.pagoPorEngenheiro?.nome, despesa.anexos.length === 0 ? 'sem comprovante' : '']))),
    ...base.despesas.filter((item) => item.reembolso?.situacao === 'reembolsada' && item.reembolso.data)
      .map((despesa) => doReembolso(despesa, 'pagos', despesa.reembolso!.data!, juntar([despesa.pagoPorEngenheiro?.nome, `paga pelo engenheiro em ${formatarDataIso(despesa.data)}`, pagoPela(despesa.reembolso!.contaPaga)]))),
    ...contasAReceber(base, hoje).map((item): LinhaFinanceira => ({
      chave: `receber-${item.id}`, aba: item.situacao === 'recebida' ? 'recebidos' : 'receber', data: (item.situacao === 'recebida' ? item.recebidoEm : item.vencimento) ?? '',
      nome: item.unidade, obraId: item.obraId, obra: nomeDaObra(item.obraId), detalhe: item.descricao, valor: item.valor, vencida: item.situacao === 'atrasada', nota: '',
      mais: juntar([item.conta, item.vencimento ? (item.situacao === 'recebida' ? `vencia ${formatarDataIso(item.vencimento)}` : textoDoVencimento(diasParaOPrazo(item.vencimento, hoje))) : '']),
      alvo: { tipo: 'venda', vendaId: item.vendaId, obraId: item.obraId, unidadeId: item.unidadeId, parcelaId: item.tipo === 'parcela' ? item.id.slice(item.vendaId.length + 1) : null },
    })),
  ]
}

/** "empresa" separa o que não é de obra; vazio são todas. */
export const daObra = (linha: LinhaFinanceira, filtro: string) => (filtro === '' ? true : filtro === 'empresa' ? !linha.obraId : linha.obraId === filtro)

export type QuadroFinanceiro = { vencidos: number; aVencer: number; total: number; feito: number }

const somar = (linhas: LinhaFinanceira[]) => Math.round(linhas.reduce((total, item) => total + item.valor, 0) * 100) / 100

/** Os dois quadros do alto: o em aberto é de qualquer data; o pago e o recebido seguem o período. */
export function resumoDoFinanceiro(linhas: LinhaFinanceira[], obra: string, noPeriodo: (data: string) => boolean): { pagar: QuadroFinanceiro; receber: QuadroFinanceiro } {
  const doFiltro = linhas.filter((item) => daObra(item, obra))
  const quadro = (aberta: AbaFinanceiro, feita: AbaFinanceiro): QuadroFinanceiro => {
    const abertas = doFiltro.filter((item) => item.aba === aberta)
    return {
      vencidos: somar(abertas.filter((item) => item.vencida)), aVencer: somar(abertas.filter((item) => !item.vencida)), total: somar(abertas),
      feito: somar(doFiltro.filter((item) => item.aba === feita && noPeriodo(item.data))),
    }
  }
  return { pagar: quadro('pagar', 'pagos'), receber: quadro('receber', 'recebidos') }
}
