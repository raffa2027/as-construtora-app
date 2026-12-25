import { contasDeContrato, contasNaEntrega, pagamentosRealizados } from '@/domain/baixa'
import { comissaoDaVenda, contasAReceber, situacaoDaVenda, tituloDaUnidade } from '@/domain/vendas'
import type { BaseDados } from '@/domain/tipos'

export type LadoDoFluxo = 'receber' | 'pagar'
/** `previsto`: se sabe que vai entrar ou sair, mas não o dia (o dinheiro da Caixa e a comissão do corretor). */
export type SituacaoDoFluxo = 'a_vencer' | 'atrasada' | 'quitada' | 'previsto'

export type ItemDoFluxo = {
  id: string
  lado: LadoDoFluxo
  obraId: string | null
  obra: string
  descricao: string
  /** aaaa-mm-dd. Vencimento do que está em aberto; data do pagamento ou do recebimento do que está quitado. Nulo no previsto. */
  data: string | null
  valor: number
  situacao: SituacaoDoFluxo
  /** Para abrir a tela de origem. */
  unidadeId?: string
}

export const SEM_OBRA = '__sem_obra__'
const centavos = (valor: number) => Math.round(valor * 100)

/**
 * Tudo o que a empresa tem a receber e a pagar, numa lista só.
 * A receber: o valor da Caixa (previsto, sem data) e as parcelas do valor extra (parcela baixada sem pagamento fica de fora).
 * A pagar: as contas a pagar lançadas, o reembolso devido ao engenheiro e a comissão do corretor ainda não gerada (prevista, sem data).
 * Já pago e já recebido entram com a data em que aconteceram.
 */
export function fluxoFinanceiro(base: BaseDados, hoje: string): ItemDoFluxo[] {
  const nomeDaObra = (obraId: string | null) => (obraId ? base.obras.find((item) => item.id === obraId)?.nome ?? 'Obra' : 'Empresa (sem obra)')
  const lista: ItemDoFluxo[] = []

  for (const conta of contasAReceber(base, hoje)) {
    const recebida = conta.situacao === 'recebida'
    const previsto = !recebida && conta.vencimento === null
    lista.push({
      id: `r-${conta.id}`, lado: 'receber', obraId: conta.obraId, obra: conta.obra,
      descricao: `${conta.unidade} · ${conta.descricao}`,
      data: recebida ? conta.recebidoEm : conta.vencimento,
      valor: conta.valor,
      situacao: recebida ? 'quitada' : previsto ? 'previsto' : conta.situacao === 'atrasada' ? 'atrasada' : 'a_vencer',
      unidadeId: conta.unidadeId,
    })
  }

  for (const despesa of base.despesas) {
    const unidade = despesa.unidadeId ? base.unidades.find((item) => item.id === despesa.unidadeId) : undefined
    const descricao = `${unidade ? `${tituloDaUnidade(unidade)} · ` : ''}${despesa.descricao}`
    const comum = { lado: 'pagar' as const, obraId: despesa.obraId, obra: nomeDaObra(despesa.obraId), descricao, valor: despesa.valor, unidadeId: despesa.unidadeId }
    if (despesa.situacao === 'a_pagar') {
      const vencimento = despesa.vencimento ?? despesa.data
      lista.push({ ...comum, id: `p-${despesa.id}`, data: vencimento, situacao: vencimento < hoje ? 'atrasada' : 'a_vencer' })
    } else if (despesa.pagoPorEngenheiro && despesa.reembolso?.situacao === 'a_reembolsar') {
      // A empresa ainda deve o reembolso ao engenheiro que pagou do bolso.
      lista.push({ ...comum, id: `p-${despesa.id}`, descricao: `Reembolso a ${despesa.pagoPorEngenheiro.nome} · ${descricao}`, data: despesa.data, situacao: despesa.data < hoje ? 'atrasada' : 'a_vencer' })
    } else {
      lista.push({ ...comum, id: `p-${despesa.id}`, data: despesa.data, situacao: 'quitada' })
    }
  }

  // Comissão do corretor ainda sem conta: prevista, sem data, depois que o contrato foi assinado e a Caixa tem valor.
  for (const venda of base.vendasUnidade) {
    if (venda.desistiuEm || situacaoDaVenda(venda) === 'reservada') continue
    if (venda.comissaoDespesaId && base.despesas.some((item) => item.id === venda.comissaoDespesaId)) continue
    if (!venda.etapas.some((etapa) => etapa.chave === 'minuta')) continue
    const total = comissaoDaVenda(venda).total
    if (!(total > 0)) continue
    const unidade = base.unidades.find((item) => item.id === venda.unidadeId)
    lista.push({
      id: `c-${venda.id}`, lado: 'pagar', obraId: venda.obraId, obra: nomeDaObra(venda.obraId),
      descricao: `${unidade ? `${tituloDaUnidade(unidade)} · ` : ''}Comissão do corretor`, data: null, valor: total, situacao: 'previsto', unidadeId: venda.unidadeId,
    })
  }
  return lista
}

/** Empreitadas, equipe técnica e material, que não são despesas: o que falta pagar e cada pagamento feito. Sem data, só o material a pagar na entrega. */
export function contratosNoFluxo(base: BaseDados, usuarioId: string, hoje: string): ItemDoFluxo[] {
  const obra = (id: string) => base.obras.find((item) => item.id === id)?.nome ?? 'Obra'
  const abertas = [...contasDeContrato(base, usuarioId, hoje).filter((item) => item.situacao !== 'paga'), ...contasNaEntrega(base, usuarioId)]
  return [
    ...abertas.map((item): ItemDoFluxo => ({
      id: `k-${item.chave}`, lado: 'pagar', obraId: item.obraId, obra: obra(item.obraId), descricao: `${item.titulo} · ${item.parcela}`,
      data: item.data || null, valor: item.falta, situacao: !item.data ? 'previsto' : item.situacao === 'atrasada' ? 'atrasada' : 'a_vencer',
    })),
    ...pagamentosRealizados(base, usuarioId, hoje).map((item): ItemDoFluxo => ({
      id: `g-${item.chave}`, lado: 'pagar', obraId: item.obraId, obra: obra(item.obraId), descricao: `${item.titulo} · ${item.parcela}`,
      data: item.data, valor: item.valor, situacao: 'quitada',
    })),
  ]
}

export type FiltroDoFluxo = {
  /** Vazio: todas as obras. `SEM_OBRA` seleciona as despesas da empresa sem obra. */
  obraId: string
  /** aaaa-mm-dd, ou vazio. */
  de: string
  ate: string
}

/** O previsto não tem data, por isso nunca sai pelo filtro de datas; só pelo de obra. */
export function filtrarFluxo(itens: ItemDoFluxo[], filtro: FiltroDoFluxo): ItemDoFluxo[] {
  return itens.filter((item) => {
    if (filtro.obraId && (filtro.obraId === SEM_OBRA ? item.obraId !== null : item.obraId !== filtro.obraId)) return false
    if (item.situacao === 'previsto' || item.data === null) return true
    if (filtro.de && item.data < filtro.de) return false
    if (filtro.ate && item.data > filtro.ate) return false
    return true
  })
}

export type TotaisDoLado = { aReceber: number; atrasado: number; quitado: number; previsto: number }
export type TotaisDoFluxo = { receber: TotaisDoLado; pagar: TotaisDoLado; saldoConfirmado: number; saldoComPrevisto: number }

const somar = (itens: ItemDoFluxo[], ...situacoes: SituacaoDoFluxo[]) => itens.filter((item) => situacoes.includes(item.situacao)).reduce((total, item) => total + centavos(item.valor), 0) / 100

/** `aReceber` já inclui o que está atrasado; `previsto` vem à parte. Saldo = o que falta entrar menos o que falta sair. */
export function totaisDoFluxo(itens: ItemDoFluxo[]): TotaisDoFluxo {
  const lado = (qual: LadoDoFluxo): TotaisDoLado => {
    const doLado = itens.filter((item) => item.lado === qual)
    return { aReceber: somar(doLado, 'a_vencer', 'atrasada'), atrasado: somar(doLado, 'atrasada'), quitado: somar(doLado, 'quitada'), previsto: somar(doLado, 'previsto') }
  }
  const receber = lado('receber')
  const pagar = lado('pagar')
  const saldoConfirmado = Math.round((receber.aReceber - pagar.aReceber) * 100) / 100
  return { receber, pagar, saldoConfirmado, saldoComPrevisto: Math.round((saldoConfirmado + receber.previsto - pagar.previsto) * 100) / 100 }
}

export type GrupoDoFluxo = { chave: string; titulo: string; itens: ItemDoFluxo[]; totais: TotaisDoFluxo }

export function agruparPorObra(itens: ItemDoFluxo[]): GrupoDoFluxo[] {
  const mapa = new Map<string, ItemDoFluxo[]>()
  for (const item of itens) mapa.set(item.obraId ?? SEM_OBRA, [...(mapa.get(item.obraId ?? SEM_OBRA) ?? []), item])
  return [...mapa.entries()]
    .map(([chave, doGrupo]) => ({ chave, titulo: doGrupo[0]!.obra, itens: doGrupo, totais: totaisDoFluxo(doGrupo) }))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeDoMes = (aaaaMm: string): string => `${MESES[Number(aaaaMm.slice(5, 7)) - 1]!.replace(/^./, (c) => c.toUpperCase())}/${aaaaMm.slice(0, 4)}`

/** Do mais antigo ao mais novo. O previsto (sem data) não entra em nenhum mês. */
export function agruparPorMes(itens: ItemDoFluxo[]): GrupoDoFluxo[] {
  const mapa = new Map<string, ItemDoFluxo[]>()
  for (const item of itens) {
    if (!item.data) continue
    const mes = item.data.slice(0, 7)
    mapa.set(mes, [...(mapa.get(mes) ?? []), item])
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([chave, doGrupo]) => ({ chave, titulo: nomeDoMes(chave), itens: doGrupo, totais: totaisDoFluxo(doGrupo) }))
}

/** Datas dos atalhos do filtro. */
export function periodoDoAtalho(atalho: 'mes' | '30dias' | 'ano' | 'tudo', hoje: string): { de: string; ate: string } {
  if (atalho === 'tudo') return { de: '', ate: '' }
  if (atalho === 'ano') return { de: `${hoje.slice(0, 4)}-01-01`, ate: `${hoje.slice(0, 4)}-12-31` }
  if (atalho === 'mes') {
    const ano = Number(hoje.slice(0, 4))
    const mes = Number(hoje.slice(5, 7))
    const ultimo = new Date(ano, mes, 0).getDate()
    return { de: `${hoje.slice(0, 7)}-01`, ate: `${hoje.slice(0, 7)}-${String(ultimo).padStart(2, '0')}` }
  }
  const fim = new Date(`${hoje}T12:00:00`)
  fim.setDate(fim.getDate() + 30)
  return { de: hoje, ate: `${fim.getFullYear()}-${String(fim.getMonth() + 1).padStart(2, '0')}-${String(fim.getDate()).padStart(2, '0')}` }
}
