import { describe, expect, it } from 'vitest'
import type { BaseDados } from '@/domain/tipos'
import { decidirRemocao, unidadeTemVenda } from '@/domain/unidades'

describe('excluir apartamento com venda', () => {
  const base = { vendasUnidade: [{ unidadeId: 'u1' }, { unidadeId: 'u2', desistiuEm: '2026-12-01' }] } as unknown as BaseDados

  it('bloqueia o que tem venda, mesmo desistida, e libera o que nunca teve', () => {
    expect(decidirRemocao(unidadeTemVenda(base, 'u1')).acao).toBe('bloquear')
    expect(decidirRemocao(unidadeTemVenda(base, 'u2')).acao).toBe('bloquear')
    expect(decidirRemocao(unidadeTemVenda(base, 'u3')).acao).toBe('excluir')
  })
})
