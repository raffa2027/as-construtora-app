import { describe, expect, it } from 'vitest'
import { tiposDasCategorias } from '@/domain/tiposDasCategorias'
import type { TipoDocumento } from '@/domain/tipos'

const tipo = (nome: string, ambito: 'OBRA' | 'EMPRESA'): TipoDocumento => ({ id: nome, nome, ambito, temValidade: false, antecedenciaDias: null, ativo: true, porUnidade: false })

const base = {
  gruposDespesa: [
    { id: 'arq', nome: 'Arquitetura e engenharia', uso: 'obra' as const },
    { id: 'esc', nome: 'Escritório', uso: 'empresa' as const },
    { id: 'tax', nome: 'Taxas', uso: 'ambos' as const },
  ],
  categoriasDespesa: [
    { id: '1', grupoId: 'arq', nome: 'ART' },
    { id: '2', grupoId: 'arq', nome: 'Projeto estrutural' },
    { id: '3', grupoId: 'arq', nome: 'Outros' },
    { id: '4', grupoId: 'esc', nome: 'Aluguel' },
    { id: '5', grupoId: 'tax', nome: 'Alvará' },
    { id: '6', grupoId: 'arq', nome: 'Antiga', inativo: true },
    { id: '7', grupoId: 'arq', nome: 'Pedidos de compra', automatica: true },
  ],
  tiposDocumento: [] as TipoDocumento[],
}

describe('categorias de despesa como tipo de documento', () => {
  it('traz só as do âmbito, sem as desativadas e as automáticas', () => {
    expect(tiposDasCategorias(base, 'OBRA').map((item) => item.categoriaId).sort()).toEqual(['1', '2', '3', '5'])
    expect(tiposDasCategorias(base, 'EMPRESA').map((item) => item.categoriaId).sort()).toEqual(['4', '5'])
  })

  it('leva o grupo no nome de "Outros"', () => {
    expect(tiposDasCategorias(base, 'OBRA').find((item) => item.categoriaId === '3')?.nome).toBe('Arquitetura e engenharia · Outros')
  })

  it('não repete o que já é tipo no mesmo âmbito', () => {
    const comTipo = { ...base, tiposDocumento: [tipo('art', 'OBRA'), tipo('Alvará', 'EMPRESA')] }
    expect(tiposDasCategorias(comTipo, 'OBRA').map((item) => item.categoriaId).sort()).toEqual(['2', '3', '5'])
  })
})
