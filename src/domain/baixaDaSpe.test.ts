import { describe, expect, it } from 'vitest'
import { contasQueVencemDepoisDaBaixa, marcarBaixaDaSpe, pausarRecorrentesDaSpe, separarPosObraDaSpe } from '@/domain/baixaDaSpe'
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

describe('pós-obra depois da baixa', () => {
  const comPosObra = marcarBaixaDaSpe({
    ...base,
    despesas: [item('daSpe', 'o'), item('daMatriz', 'o', undefined, { daMatriz: true }), item('outraObra', 'x')],
    pedidos: [{ obraId: 'o', numero: 1 }, { obraId: 'o', numero: 2, daMatriz: true }],
    planosPagamentoCompra: [], recebimentos: [], contratosServico: [], contratosEmpreitada: [], vendasUnidade: [{ obraId: 'o' }],
    pagamentosCompra: [{ obraId: 'o', numeroPedido: 1 }, { obraId: 'o', numeroPedido: 2 }],
  } as unknown as BaseDados, 'o', '2027-06-01')

  it('na matriz entra só o que ela paga; na SPE, o resto', () => {
    const naMatriz = separarPosObraDaSpe(comPosObra, true)
    const naSpe = separarPosObraDaSpe(comPosObra, false)
    expect([naMatriz.despesas.map((d) => d.id), naMatriz.pagamentosCompra.map((p) => p.numeroPedido), naMatriz.vendasUnidade.length]).toEqual([['daMatriz', 'outraObra'], [2], 0])
    expect([naSpe.despesas.map((d) => d.id), naSpe.pagamentosCompra.map((p) => p.numeroPedido), naSpe.vendasUnidade.length]).toEqual([['daSpe', 'outraObra'], [1], 1])
  })

  it('desfeita a baixa, tudo volta a ser da SPE', () => {
    const reaberta = marcarBaixaDaSpe(comPosObra, 'o', null)
    expect(separarPosObraDaSpe(reaberta, true)).toBe(reaberta)
  })
})
