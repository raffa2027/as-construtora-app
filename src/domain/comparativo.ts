import { estoqueDaObra, gastoDaEtapa } from '@/domain/estoque'
import { resumoDaObra, totaisDoOrcamento, totalDoItem } from '@/domain/orcamento'
import type { BaseDados, Etapa, OrcamentoEtapa } from '@/domain/tipos'

/**
 * Orçado × realizado em material, por etapa. O orçado é o material do orçamento aprovado (material da SINAPI e itens próprios de
 * material). O realizado é o que foi recebido direto para a etapa mais o que saiu do estoque para ela, pelo preço médio.
 * Mão de obra e empreitadas ficam de fora: ainda não há realizado delas (virá com Valores e pagamentos).
 */

function arredondar(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

/** Material de um orçamento: parte de material da SINAPI e itens próprios do tipo material. */
export function materialDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitadas'>): number {
  const proprios = orcamento.itens.filter((item) => item.origem === 'proprio' && item.tipoCusto === 'material').reduce((soma, item) => soma + totalDoItem(item), 0)
  return arredondar(totaisDoOrcamento(orcamento).materialSinapi + proprios)
}

export type SituacaoDoGasto = 'dentro' | 'atencao' | 'estourou' | 'sem_orcamento' | 'sem_gasto'

export const ROTULO_GASTO: Record<SituacaoDoGasto, string> = {
  dentro: 'Dentro do orçado',
  atencao: 'Perto do limite',
  estourou: 'Acima do orçado',
  sem_orcamento: 'Sem orçamento',
  sem_gasto: 'Sem gasto',
}

export type LinhaDoComparativo = {
  etapa: Etapa
  orcado: number
  realizado: number
  /** Recebido direto para a etapa. */
  direto: number
  /** Usado do estoque na etapa. */
  doEstoque: number
  /** Orçado menos realizado: negativo quer dizer que passou. */
  diferenca: number
  /** Realizado ÷ orçado, em %. Vazio quando não há orçado. */
  percentual: number | null
  situacao: SituacaoDoGasto
}

export type ComparativoDaObra = {
  linhas: LinhaDoComparativo[]
  orcado: number
  realizado: number
  diferenca: number
  percentual: number | null
  /** Valor do que está no estoque e ainda não foi usado em etapa nenhuma. */
  emEstoque: number
  /** Total aprovado do orçamento, com mão de obra e empreitadas: só para referência. */
  orcamentoTotal: number
}

export function situacaoDoGasto(orcado: number, realizado: number): SituacaoDoGasto {
  if (orcado <= 0) return realizado > 0 ? 'sem_orcamento' : 'sem_gasto'
  if (realizado <= 0) return 'sem_gasto'
  const razao = realizado / orcado
  if (razao > 1.00001) return 'estourou'
  return razao >= 0.9 ? 'atencao' : 'dentro'
}

export function comparativoDaObra(base: BaseDados, obraId: string): ComparativoDaObra {
  const resumo = resumoDaObra(base, obraId)
  const linhas = resumo.etapas.map((item): LinhaDoComparativo => {
    const orcado = arredondar(item.grupos.reduce((soma, grupo) => soma + (grupo.vigente ? materialDoOrcamento(grupo.vigente) : 0), 0))
    const gasto = gastoDaEtapa(base, obraId, item.etapa.id)
    return {
      etapa: item.etapa, orcado, realizado: gasto.total, direto: gasto.direto, doEstoque: gasto.doEstoque,
      diferenca: arredondar(orcado - gasto.total), percentual: orcado > 0 ? Math.round((gasto.total / orcado) * 1000) / 10 : null,
      situacao: situacaoDoGasto(orcado, gasto.total),
    }
  })
  const orcado = arredondar(linhas.reduce((soma, linha) => soma + linha.orcado, 0))
  const realizado = arredondar(linhas.reduce((soma, linha) => soma + linha.realizado, 0))
  return {
    linhas, orcado, realizado, diferenca: arredondar(orcado - realizado),
    percentual: orcado > 0 ? Math.round((realizado / orcado) * 1000) / 10 : null,
    emEstoque: arredondar(estoqueDaObra(base, obraId).saldos.reduce((soma, saldo) => soma + Math.max(0, saldo.valor), 0)),
    orcamentoTotal: resumo.totalAprovado,
  }
}
