import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { categoriasDeVendaGerais, custosGeraisDeVenda, ehCategoriaDeVenda, semCustosDeVenda } from '@/domain/custosDeVenda'
import type { BaseDados } from '@/domain/tipos'
import { lancarCustoDaVenda } from '@/domain/vendas'

const inicial = criarBaseInicial()
const admin = inicial.usuarios.find((usuario) => usuario.administradorGeral)!.id

describe('custos gerais de venda', () => {
  it('o grupo "Custos de vendas" também é de venda; comissão e corretagem ficam só no apartamento', () => {
    const base: BaseDados = {
      ...inicial,
      gruposDespesa: [{ id: 'gd-vendas', nome: 'Custos de vendas', uso: 'obra' }],
      categoriasDespesa: ['Corretagem', 'Comissões', 'Publicidade'].map((nome) => ({ id: nome, grupoId: 'gd-vendas', nome })),
    }
    expect(ehCategoriaDeVenda(base, 'Comissões')).toBe(true)
    expect(categoriasDeVendaGerais(base).map((item) => item.nome)).toEqual(['Publicidade'])
  })

  it('lança sem apartamento, mesmo em obra concluída não é pós-obra, e sai das despesas da obra', () => {
    const base: BaseDados = {
      ...inicial,
      obras: [{ ...inicial.obras[0]!, id: 'o1', status: 'OBRA CONCLUÍDA' } as BaseDados['obras'][number]],
      gruposDespesa: [{ id: 'gv', nome: 'Vendas', uso: 'obra' }],
      categoriasDespesa: [{ id: 'cp', grupoId: 'gv', nome: 'Publicidade' }],
    }
    const feito = lancarCustoDaVenda(base, admin, { obraId: 'o1' }, { categoriaId: 'cp', valor: 300, vencimento: '30/12/2026', detalhe: 'placa', guia: [], comprovante: [], jaPago: false }, { agora: () => '2026-12-26T10:00:00.000Z', novoId: () => 'd1' })
    if (!feito.ok) throw new Error(feito.erro)
    const [conta] = custosGeraisDeVenda(feito.base, 'o1')
    expect(conta).toMatchObject({ valor: 300, situacao: 'a_pagar' })
    expect(conta!.posObra).toBeUndefined()
    expect(semCustosDeVenda(feito.base, 'o1').despesas).toHaveLength(0)
  })
})
