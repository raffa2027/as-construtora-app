import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { resultadoDaObra } from '@/domain/resultado'
import type { BaseDados } from '@/domain/tipos'

const base = {
  ...criarBaseInicial(),
  empresas: [{ id: 'spe', tipo: 'SPE', razaoSocial: 'SPE', cnpj: '', contas: [] }],
  obras: [{ id: 'o', nome: 'Obra', status: 'OBRA CONCLUÍDA', empresaDeVendasId: 'spe', campos: [], equipeIds: [] }],
  unidades: [{ id: 'u1', obraId: 'o', numero: '1', area: 60, camposValores: {} }, { id: 'u2', obraId: 'o', numero: '2', area: 40, camposValores: {} }],
  despesas: [
    { id: 'a', obraId: null, empresaId: 'spe', categoriaId: 'x', valor: 1000, data: '2026-10-01', situacao: 'a_pagar', anexos: [] },
    { id: 'b', obraId: null, categoriaId: 'x', valor: 500, data: '2026-10-01', anexos: [] },
  ],
} as unknown as BaseDados

describe('resultado da obra de uma SPE', () => {
  it('desconta o administrativo da SPE, e não o da construtora', () => {
    const resultado = resultadoDaObra(base, 'o', false)
    if (!resultado.pronto) throw new Error(resultado.motivos.join())
    expect(resultado.unidades.map((item) => item.administrativo)).toEqual([600, 400])
    expect([resultado.totais.administrativo, resultado.totais.resultado, resultado.totais.aPagar]).toEqual([1000, -1000, 1000])
  })
})
