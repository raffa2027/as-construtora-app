import { lancamentosDaObra } from '@/domain/avanco'
import { subetapasDaEtapa } from '@/domain/subetapas'
import type { BaseDados } from '@/domain/tipos'

export type PontoDaEvolucao = { semana: string; percentual: number }

export type EventoDaEtapa = {
  semana: string
  de: number
  para: number
  autorNome: string
  atualizadoEm: string
  anotacao: string
  /** Só quando o percentual da etapa diminuiu nesta semana. */
  justificativa: string
  subetapas: { nome: string; de: number; para: number }[]
}

export type HistoricoDaEtapa = {
  pontos: PontoDaEvolucao[]
  /** Do mais recente para o mais antigo. */
  eventos: EventoDaEtapa[]
  /** Semana em que a etapa chegou a 100% (a última vez), ou nulo. */
  concluidaNaSemana: string | null
  subetapas: { id: string; nome: string; percentual: number; concluidaNaSemana: string | null }[]
}

/**
 * Conta a história da etapa a partir dos avanços semanais já lançados: a evolução do percentual,
 * o que mudou em cada semana, as anotações e a semana em que cada sub-etapa fechou em 100%.
 */
export function historicoDaEtapa(base: BaseDados, etapaId: string): HistoricoDaEtapa | null {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return null
  const subetapas = subetapasDaEtapa(etapa)
  const lancamentos = [...lancamentosDaObra(base, etapa.obraId)].reverse()
  const pontos: PontoDaEvolucao[] = []
  const eventos: EventoDaEtapa[] = []
  let anterior = 0
  let concluidaNaSemana: string | null = null
  const anteriorDaSub = new Map<string, number>()
  const concluidaDaSub = new Map<string, string | null>()

  for (const lancamento of lancamentos) {
    const lido = lancamento.percentuais[etapa.id]
    if (lido === undefined) continue
    pontos.push({ semana: lancamento.semana, percentual: lido })
    const mudancas: EventoDaEtapa['subetapas'] = []
    for (const sub of subetapas) {
      const valor = lancamento.percentuais[sub.id]
      if (valor === undefined) continue
      // Na primeira vez que a sub-etapa aparece, ela herda o percentual que a etapa tinha.
      const antes = anteriorDaSub.get(sub.id) ?? anterior
      if (valor !== antes) mudancas.push({ nome: sub.nome, de: antes, para: valor })
      if (valor === 100 && antes < 100) concluidaDaSub.set(sub.id, lancamento.semana)
      if (valor < 100) concluidaDaSub.set(sub.id, null)
      anteriorDaSub.set(sub.id, valor)
    }
    const anotacao = lancamento.anotacoes?.[etapa.id] ?? ''
    if (lido === 100 && anterior < 100) concluidaNaSemana = lancamento.semana
    if (lido < 100) concluidaNaSemana = null
    if (lido !== anterior || anotacao || mudancas.length) {
      eventos.push({
        semana: lancamento.semana,
        de: anterior,
        para: lido,
        autorNome: lancamento.autorNome,
        atualizadoEm: lancamento.atualizadoEm,
        anotacao,
        justificativa: lido < anterior ? lancamento.justificativa : '',
        subetapas: mudancas,
      })
    }
    anterior = lido
  }

  const ultimo = lancamentos.at(-1)
  return {
    pontos,
    eventos: eventos.reverse(),
    concluidaNaSemana,
    subetapas: subetapas.map((sub) => ({
      id: sub.id,
      nome: sub.nome,
      percentual: ultimo?.percentuais[sub.id] ?? anteriorDaSub.get(sub.id) ?? 0,
      concluidaNaSemana: concluidaDaSub.get(sub.id) ?? null,
    })),
  }
}
