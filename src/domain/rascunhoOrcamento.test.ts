import { describe, expect, it } from 'vitest'
import { chaveDoRascunho, conteudoIgual, conteudoVazio, lerRascunho, rascunhoValeOferecer } from '@/domain/rascunhoOrcamento'

const proprio = { id: 'p', origem: 'proprio' as const, codigo: null, descricao: 'Portão', unidade: 'UN', quantidade: 1, mes: null, modo: null, precoSinapi: null, partes: null, precoProprio: 10, tipoCusto: 'material' as const }

describe('rascunho do orçamento', () => {
  it('cada pessoa, etapa e orçamento tem a sua chave', () => {
    expect(chaveDoRascunho('u1', 'e1', 1)).not.toBe(chaveDoRascunho('u2', 'e1', 1))
    expect(chaveDoRascunho('u1', 'e1', 1)).not.toBe(chaveDoRascunho('u1', 'e2', 1))
    expect(chaveDoRascunho('u1', 'e1', 1)).not.toBe(chaveDoRascunho('u1', 'e1', 2))
  })

  it('compara o conteúdo pelo valor', () => {
    expect(conteudoIgual(conteudoVazio(), conteudoVazio())).toBe(true)
    expect(conteudoIgual({ itens: [proprio], empreitadas: [] }, { itens: [{ ...proprio, quantidade: 2 }], empreitadas: [] })).toBe(false)
  })

  it('só oferece rascunho que difere do salvo', () => {
    const rascunho = { itens: [proprio], empreitadas: [], guardadoEm: '2026-12-08T10:00:00Z' }
    expect(rascunhoValeOferecer(null, conteudoVazio())).toBe(false)
    expect(rascunhoValeOferecer(rascunho, conteudoVazio())).toBe(true)
    expect(rascunhoValeOferecer(rascunho, { itens: [proprio], empreitadas: [] })).toBe(false)
  })

  it('texto estragado ou incompleto vira sem rascunho', () => {
    expect(lerRascunho(null)).toBeNull()
    expect(lerRascunho('{não é json')).toBeNull()
    expect(lerRascunho('{"itens":1}')).toBeNull()
    expect(lerRascunho(JSON.stringify({ itens: [], empreitadas: [], guardadoEm: '2026-12-08T10:00:00Z' }))?.itens).toEqual([])
  })
})
