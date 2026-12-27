import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { comContaPagadora, contasParaPagar } from '@/domain/contaPagadora'
import type { BaseDados, ContaDaEmpresa, Empresa } from '@/domain/tipos'

const conta = (id: string): ContaDaEmpresa => ({ id, apelido: id, banco: '', agencia: '', conta: '', tipoConta: 'CORRENTE', pix: '' })
const empresa = (id: string, tipo: Empresa['tipo'], ...contas: string[]): Empresa => ({ id, tipo, razaoSocial: id, cnpj: '', contas: contas.map(conta) })
const base = {
  ...criarBaseInicial(),
  empresas: [empresa('matriz', 'CONSTRUTORA', 'm1', 'm2'), empresa('filial', 'FILIAL_RET'), empresa('spe', 'SPE', 's1')],
  obras: [{ id: 'ret', empresaDeVendasId: 'filial' }, { id: 'dela', empresaDeVendasId: 'spe' }] as BaseDados['obras'],
  despesas: [{ id: 'd1' }] as BaseDados['despesas'],
}
const paga = (obraId: string | null, contaId: string | null) => {
  const resultado = comContaPagadora({ ok: true, id: 'd1', base }, 'despesa', obraId, contaId)
  return resultado.ok ? resultado.base.despesas[0]!.contaPagaId : 'erro'
}

describe('conta que pagou', () => {
  it('a obra em RET usa as contas da matriz e a da SPE, as dela; sem obra, todas', () => {
    expect(contasParaPagar(base, 'ret').map((item) => item.valor)).toEqual(['m1', 'm2'])
    expect(contasParaPagar(base, 'dela').map((item) => item.valor)).toEqual(['s1'])
    expect(contasParaPagar(base, null)).toHaveLength(3)
  })

  it('com uma conta só registra sozinho; com várias, só a escolhida e nunca a de outra empresa', () => {
    expect(paga('dela', null)).toBe('s1')
    expect(paga('ret', null)).toBeUndefined()
    expect(paga('ret', 'm2')).toBe('m2')
    expect(paga('ret', 's1')).toBeUndefined()
  })
})
