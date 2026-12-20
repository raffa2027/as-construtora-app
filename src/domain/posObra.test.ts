import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { atendimentosDaObra, salvarAtendimento } from '@/domain/posObra'
import type { BaseDados, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { agora: () => '2026-12-12T10:00:00.000Z', novoId: () => `id-${++n}` } as Relogio
const entrada = { data: '2026-12-10', local: 'Apto 101', pedido: 'Infiltração no quarto', feito: '', quemFez: '', situacao: 'aberto' as const, fotos: [] }

function cenario(status: 'OBRA CONCLUÍDA' | 'EM EXECUÇÃO'): { base: BaseDados; admin: string } {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  return { base: { ...inicial, obras: [...inicial.obras, { ...inicial.obras[0], id: 'o1', nome: 'Obra', status }] }, admin: admin.id }
}

describe('diário de pós-obra', () => {
  it('registra, corrige e lista do mais recente para o mais antigo', () => {
    const { base, admin } = cenario('OBRA CONCLUÍDA')
    const a = salvarAtendimento(base, admin, 'o1', null, entrada, relogio)
    if (!a.ok) throw new Error(a.erro)
    const b = salvarAtendimento(a.base, admin, 'o1', null, { ...entrada, data: '2026-12-11', local: 'Portaria' }, relogio)
    if (!b.ok) throw new Error(b.erro)
    expect(atendimentosDaObra(b.base, 'o1').map((x) => x.local)).toEqual(['Portaria', 'Apto 101'])
    const c = salvarAtendimento(b.base, admin, 'o1', a.id!, { ...entrada, feito: 'Refeito o reboco', situacao: 'resolvido' }, relogio)
    if (!c.ok) throw new Error(c.erro)
    const corrigido = c.base.atendimentosPosObra.find((x) => x.id === a.id)!
    expect(corrigido.situacao).toBe('resolvido')
    expect(corrigido.corrigidoEm).toBeTruthy()
    expect(c.base.atendimentosPosObra).toHaveLength(2)
  })

  it('exige local, pedido e, para resolver, o que foi feito', () => {
    const { base, admin } = cenario('OBRA CONCLUÍDA')
    expect(salvarAtendimento(base, admin, 'o1', null, { ...entrada, local: ' ' }, relogio).ok).toBe(false)
    expect(salvarAtendimento(base, admin, 'o1', null, { ...entrada, pedido: '' }, relogio).ok).toBe(false)
    expect(salvarAtendimento(base, admin, 'o1', null, { ...entrada, data: '' }, relogio).ok).toBe(false)
    expect(salvarAtendimento(base, admin, 'o1', null, { ...entrada, situacao: 'resolvido' }, relogio).ok).toBe(false)
  })

  it('recusa obra que ainda não foi concluída', () => {
    const { base, admin } = cenario('EM EXECUÇÃO')
    const r = salvarAtendimento(base, admin, 'o1', null, entrada, relogio)
    expect(r.ok).toBe(false)
  })
})
