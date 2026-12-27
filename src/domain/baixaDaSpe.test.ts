import { describe, expect, it } from 'vitest'
import { contasQueVencemDepoisDaBaixa, pausarRecorrentesDaSpe } from '@/domain/baixaDaSpe'
import type { BaseDados } from '@/domain/tipos'

const item = (id: string, obraId: string | null, empresaId?: string, extra = {}) => ({ id, obraId, empresaId, ativa: true, ...extra })
const base = {
  obras: [{ id: 'o', empresaDeVendasId: 'spe' }],
  contasRecorrentes: [item('daObra', 'o'), item('adm', null, 'spe'), item('matriz', null), item('outra', 'x')],
  despesas: [
    item('antes', null, 'spe', { situacao: 'a_pagar', vencimento: '2027-05-10' }),
    item('depois', 'o', undefined, { situacao: 'a_pagar', vencimento: '2027-07-10' }),
    item('paga', null, 'spe', { situacao: 'paga', vencimento: '2027-07-10' }),
    item('daMatriz', null, undefined, { situacao: 'a_pagar', vencimento: '2027-07-10' }),
  ],
} as unknown as BaseDados

describe('baixa da SPE', () => {
  it('pausa só as contas que se repetem da SPE', () => {
    expect(pausarRecorrentesDaSpe(base, 'o').contasRecorrentes.filter((c) => c.ativa).map((c) => c.id)).toEqual(['matriz', 'outra'])
  })
  it('avisa só as contas dela em aberto que vencem depois', () => {
    expect(contasQueVencemDepoisDaBaixa(base, 'o', '2027-06-01').map((c) => c.id)).toEqual(['depois'])
  })
})
