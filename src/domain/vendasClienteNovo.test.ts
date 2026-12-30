import { describe, expect, it } from 'vitest'

import { GRUPOS_DE_VENDA, incluirCategoriasDeVendas } from '@/domain/categoriasDespesa'
import { categoriasDeVendaGerais } from '@/domain/custosDeVenda'
import { categoriasDeCustoDaVenda } from '@/domain/vendas'
import type { BaseDados } from '@/domain/tipos'

const base = (grupo: string, categorias: string[]) => ({
  usuarios: [{ id: 'adm', administradorGeral: true, ativo: true }],
  perfis: [],
  gruposDespesa: [{ id: 'gd-vendas', nome: grupo, uso: 'obra' }],
  categoriasDespesa: categorias.map((nome) => ({ id: nome, grupoId: 'gd-vendas', nome })),
}) as unknown as BaseDados

describe('grupo de vendas do cliente novo', () => {
  const cliente = base('Custos de vendas', ['Corretagem', 'Comissões', 'Publicidade', 'Estande e decorado', 'ITBI da venda', 'Cartório da venda'])

  it('oferece os custos do apartamento e os gerais', () => {
    expect(categoriasDeCustoDaVenda(cliente).map((c) => c.nome)).toEqual(['ITBI da venda', 'Cartório da venda'])
    expect(categoriasDeVendaGerais(cliente).map((c) => c.nome)).toEqual(['Publicidade', 'Estande e decorado'])
  })

  it('o botão não cria um segundo grupo de vendas, com qualquer dos dois nomes', () => {
    for (const nome of ['Custos de vendas', 'Vendas']) {
      let n = 0
      const r = incluirCategoriasDeVendas(base(nome, []), 'adm', () => `novo-${++n}`)
      expect(r.ok).toBe(true)
      if (!r.ok) continue
      expect(r.base.gruposDespesa.map((g) => g.nome)).toEqual([nome, 'Terreno'])
      expect(r.base.categoriasDespesa.filter((c) => c.grupoId === 'gd-vendas')).toHaveLength(GRUPOS_DE_VENDA[0]!.categorias.length)
    }
  })
})
