import { ehDiaria } from '@/domain/despesas'
import { maoDeObraDaObra } from '@/domain/empreitadas'
import { estoqueDaObra, gastoDaEtapa, linhasDeCompra } from '@/domain/estoque'
import { linhasAvulsas } from '@/domain/materialAvulso'
import { saldosDosPedidos } from '@/domain/pagamentosCompra'
import { resumoDaObra, totaisDoOrcamento, totalDoItem } from '@/domain/orcamento'
import type { BaseDados, Etapa, OrcamentoEtapa } from '@/domain/tipos'

/**
 * Orçado × realizado por etapa, em material, empreitadas de mão de obra e diárias.
 * Material: o orçado é o material do orçamento aprovado (SINAPI e itens próprios de material); o realizado é o que foi recebido
 * direto para a etapa mais o que saiu do estoque para ela, pelo preço médio.
 * Empreitadas: o orçado é o valor das empreitadas do orçamento aprovado (previsão); o contratado é o dos contratos aprovados (compromisso);
 * o realizado é o que o administrador registrou como pago nesses contratos.
 * Diárias: o orçado são os itens próprios do tipo diária; o realizado são as despesas de diária já pagas na etapa.
 * A mão de obra da SINAPI e os itens próprios de equipamento e outros não têm realizado e ficam de fora.
 */

function arredondar(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

/** Material de um orçamento: parte de material da SINAPI e itens próprios do tipo material. */
export function materialDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitadas'>): number {
  const proprios = orcamento.itens.filter((item) => item.origem === 'proprio' && item.tipoCusto === 'material').reduce((soma, item) => soma + totalDoItem(item), 0)
  return arredondar(totaisDoOrcamento(orcamento).materialSinapi + proprios)
}

/** Diárias previstas num orçamento (no item próprio, o tipo de custo `mao_de_obra`). */
export function diariasDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens'>): number {
  return arredondar(orcamento.itens.filter((item) => item.origem === 'proprio' && item.tipoCusto === 'mao_de_obra').reduce((soma, item) => soma + totalDoItem(item), 0))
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
  /** Material mais empreitadas mais diárias. */
  orcado: number
  realizado: number
  materialOrcado: number
  materialRealizado: number
  empreitadaOrcada: number
  empreitadaContratada: number
  empreitadaPaga: number
  diariaOrcada: number
  diariaPaga: number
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
  /** Material recebido para o pós-obra: fica fora das etapas e não tem orçamento. */
  posObra: number
  /** Material comprado: o que valem os pedidos aprovados, quanto já foi pago ao fornecedor e quanto falta. */
  compras: { total: number; pago: number; aPagar: number }
  /** Total aprovado do orçamento, com toda a mão de obra, equipamento e outros: só para referência. */
  orcamentoTotal: number
}

export function situacaoDoGasto(orcado: number, realizado: number): SituacaoDoGasto {
  if (orcado <= 0) return realizado > 0 ? 'sem_orcamento' : 'sem_gasto'
  if (realizado <= 0) return 'sem_gasto'
  const razao = realizado / orcado
  if (razao > 1.00001) return 'estourou'
  return razao >= 0.9 ? 'atencao' : 'dentro'
}

function compras(base: BaseDados, obraId: string) {
  const saldos = saldosDosPedidos(base, obraId)
  return {
    total: arredondar(saldos.reduce((soma, item) => soma + item.total, 0)),
    pago: arredondar(saldos.reduce((soma, item) => soma + item.pago, 0)),
    aPagar: arredondar(saldos.reduce((soma, item) => soma + item.aPagar, 0)),
  }
}

export function comparativoDaObra(base: BaseDados, obraId: string): ComparativoDaObra {
  const resumo = resumoDaObra(base, obraId)
  const maoDeObra = maoDeObraDaObra(base, obraId).etapas
  const linhas = resumo.etapas.map((item): LinhaDoComparativo => {
    const materialOrcado = arredondar(item.grupos.reduce((soma, grupo) => soma + (grupo.vigente ? materialDoOrcamento(grupo.vigente) : 0), 0))
    const gasto = gastoDaEtapa(base, obraId, item.etapa.id)
    const daEtapa = maoDeObra.find((mao) => mao.etapa.id === item.etapa.id)
    const empreitadaOrcada = daEtapa?.orcado ?? 0
    const empreitadaContratada = daEtapa?.contratado ?? 0
    const empreitadaPaga = daEtapa?.pago ?? 0
    const diariaOrcada = arredondar(item.grupos.reduce((soma, grupo) => soma + (grupo.vigente ? diariasDoOrcamento(grupo.vigente) : 0), 0))
    // Conta a pagar ainda não é gasto; o que o engenheiro pagou do bolso já é.
    const diariaPaga = arredondar(base.despesas.filter((despesa) => despesa.obraId === obraId && despesa.etapaId === item.etapa.id && ehDiaria(despesa) && !despesa.posObra && !despesa.atendimentoId && despesa.situacao !== 'a_pagar').reduce((soma, despesa) => soma + despesa.valor, 0))
    const orcado = arredondar(materialOrcado + empreitadaOrcada + diariaOrcada)
    const realizado = arredondar(gasto.total + empreitadaPaga + diariaPaga)
    return {
      etapa: item.etapa, orcado, realizado, materialOrcado, materialRealizado: gasto.total, empreitadaOrcada, empreitadaContratada, empreitadaPaga, diariaOrcada, diariaPaga,
      direto: gasto.direto, doEstoque: gasto.doEstoque,
      diferenca: arredondar(orcado - realizado), percentual: orcado > 0 ? Math.round((realizado / orcado) * 1000) / 10 : null,
      situacao: situacaoDoGasto(orcado, realizado),
    }
  })
  const orcado = arredondar(linhas.reduce((soma, linha) => soma + linha.orcado, 0))
  const realizado = arredondar(linhas.reduce((soma, linha) => soma + linha.realizado, 0))
  return {
    linhas, orcado, realizado, diferenca: arredondar(orcado - realizado),
    percentual: orcado > 0 ? Math.round((realizado / orcado) * 1000) / 10 : null,
    posObra: arredondar(linhasDeCompra(base, obraId).filter((linha) => linha.destino?.tipo === 'pos_obra').reduce((soma, linha) => soma + linha.quantidade * linha.precoLiquido, 0)
      + linhasAvulsas(base, obraId).filter((linha) => linha.destino.tipo === 'pos_obra').reduce((soma, linha) => soma + linha.valor, 0)),
    emEstoque: arredondar(estoqueDaObra(base, obraId).saldos.reduce((soma, saldo) => soma + Math.max(0, saldo.valor), 0)),
    compras: compras(base, obraId),
    orcamentoTotal: resumo.totalAprovado,
  }
}

export type CustoDaEtapa = { nome: string; despesas: number; material: number; empreitada: number; total: number }

/** O que cada etapa custou: despesas ligadas a ela, material recebido ou usado nela e empreitadas aprovadas, pagas ou não. */
export function custosPorEtapa(base: BaseDados, obraId: string): CustoDaEtapa[] {
  return comparativoDaObra(base, obraId).linhas.map((linha) => {
    const despesas = arredondar(base.despesas.filter((item) => item.obraId === obraId && !item.unidadeId && item.etapaId === linha.etapa.id).reduce((soma, item) => soma + item.valor, 0))
    const material = linha.materialRealizado
    const empreitada = Math.max(linha.empreitadaContratada, linha.empreitadaPaga)
    return { nome: linha.etapa.nome, despesas, material, empreitada, total: arredondar(despesas + material + empreitada) }
  }).filter((item) => item.total > 0)
}
