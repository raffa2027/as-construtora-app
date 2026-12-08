import type { EmpreitadaOrcamento, ItemOrcamento } from '@/domain/tipos'

/** O que o engenheiro está montando na tela: os itens e as empreitadas do orçamento, salvos ou não. */
export type ConteudoOrcamento = { itens: ItemOrcamento[]; empreitadas: EmpreitadaOrcamento[] }

/** Rascunho automático: o conteúdo ainda não salvo, guardado neste aparelho. */
export type RascunhoOrcamento = ConteudoOrcamento & { guardadoEm: string }

export function conteudoVazio(): ConteudoOrcamento {
  return { itens: [], empreitadas: [] }
}

export function conteudoIgual(a: ConteudoOrcamento, b: ConteudoOrcamento): boolean {
  return JSON.stringify([a.itens, a.empreitadas]) === JSON.stringify([b.itens, b.empreitadas])
}

/** Um rascunho por pessoa, etapa e orçamento. */
export function chaveDoRascunho(usuarioId: string, etapaId: string, numero: number): string {
  return `as-obras.rascunho-orcamento.v1.${usuarioId}.${etapaId}.${numero}`
}

/** Só vale oferecer o rascunho se ele traz algo diferente do que já está salvo. */
export function rascunhoValeOferecer(rascunho: RascunhoOrcamento | null, salvo: ConteudoOrcamento): rascunho is RascunhoOrcamento {
  return rascunho !== null && !conteudoIgual(rascunho, salvo)
}

/** Lê o rascunho guardado, sem confiar no formato: texto estragado vira "sem rascunho". */
export function lerRascunho(texto: string | null): RascunhoOrcamento | null {
  if (!texto) return null
  try {
    const lido = JSON.parse(texto) as Partial<RascunhoOrcamento> | null
    if (!lido || !Array.isArray(lido.itens) || !Array.isArray(lido.empreitadas) || typeof lido.guardadoEm !== 'string') return null
    return { itens: lido.itens, empreitadas: lido.empreitadas, guardadoEm: lido.guardadoEm }
  } catch {
    return null
  }
}
