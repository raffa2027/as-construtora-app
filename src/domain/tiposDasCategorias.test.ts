import { describe, expect, it } from 'vitest'
import { categoriasComoTipos } from '@/domain/tiposDasCategorias'
import type { TipoDocumento } from '@/domain/tipos'

const tipo = (nome: string, ambito: 'OBRA' | 'EMPRESA', ativo = true): TipoDocumento => ({ id: nome, nome, ambito, temValidade: false, antecedenciaDias: null, ativo, porUnidade: false })

const base = {
  gruposDespesa: [
    { id: 'tax', nome: 'Taxas', uso: 'ambos' as const },
    { id: 'gd-materiais', nome: 'Compra de materiais', uso: 'obra' as const },
    { id: 'arq', nome: 'Arquitetura e engenharia', uso: 'obra' as const },
    { id: 'esc', nome: 'Escritório', uso: 'empresa' as const },
  ],
  categoriasDespesa: [
    { id: '1', grupoId: 'arq', nome: 'ART' },
    { id: '8', grupoId: 'gd-materiais', nome: 'Material avulso' },
    { id: '2', grupoId: 'arq', nome: 'Projeto estrutural' },
    { id: '3', grupoId: 'arq', nome: 'Outros' },
    { id: '4', grupoId: 'esc', nome: 'Aluguel' },
    { id: '5', grupoId: 'tax', nome: 'Alvará' },
    { id: '6', grupoId: 'arq', nome: 'Antiga', inativo: true },
    { id: '7', grupoId: 'arq', nome: 'Pedidos de compra', automatica: true },
  ],
  tiposDocumento: [] as TipoDocumento[],
}

const nomes = (ambito: 'OBRA' | 'EMPRESA', dados = base) => categoriasComoTipos(dados, ambito).map((grupo) => [grupo.nome, grupo.subcategorias.map((item) => item.rotulo)])

describe('categorias de despesa como tipo de documento', () => {
  it('agrupa só as do âmbito, sem as desativadas e as automáticas', () => {
    expect(nomes('OBRA')).toEqual([['Arquitetura e engenharia', ['ART', 'Outros', 'Projeto estrutural']], ['Taxas', ['Alvará']]])
    expect(nomes('EMPRESA')).toEqual([['Escritório', ['Aluguel']], ['Taxas', ['Alvará']]])
  })

  it('leva a categoria no nome de "Outros"', () => {
    expect(categoriasComoTipos(base, 'OBRA')[0]!.subcategorias[1]!.nome).toBe('Arquitetura e engenharia · Outros')
  })

  it('usa o tipo que já existe e esconde o que foi desativado', () => {
    const comTipos = { ...base, tiposDocumento: [tipo('art', 'OBRA'), tipo('Projeto estrutural', 'OBRA', false), tipo('Alvará', 'EMPRESA')] }
    const obra = categoriasComoTipos(comTipos, 'OBRA')
    expect(obra[0]!.subcategorias.map((item) => [item.rotulo, item.tipoId])).toEqual([['ART', 'art'], ['Outros', null]])
    expect(obra[1]!.subcategorias[0]!.tipoId).toBeNull()
  })
})
