import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { materiaisPorTipo } from '@/domain/materiaisPorTipo'
import { salvarMaterial } from '@/domain/pedidos'
import { materiaisEmHtml } from '@/domain/relatorioMateriais'
import { classificarMateriais, excluirTipoMaterial, materiaisSemTipo, salvarTipoMaterial, sugerirTipo } from '@/domain/tiposMaterial'
import type { BaseDados, Relogio } from '@/domain/tipos'

const inicial = criarBaseInicial()
const admin = inicial.usuarios.find((usuario) => usuario.administradorGeral)!.id
let numero = 0
const relogio = { agora: () => '2026-12-26T10:00:00.000Z', novoId: () => `n${++numero}` } as Relogio
const tipos = [{ id: 't-cim', nome: 'Cimento' }, { id: 't-telha', nome: 'Telhas' }, { id: 't-ele', nome: 'Elétrica' }]

describe('tipos de material', () => {
  it('sugere pelo nome, com o mais específico na frente', () => {
    expect(sugerirTipo('Cimento CP II 50 kg', tipos)).toBe('t-cim')
    expect(sugerirTipo('Telha cerâmica', tipos)).toBe('t-telha')
    expect(sugerirTipo('Eletroduto PVC 25', tipos)).toBe('t-ele')
    expect(sugerirTipo('Prego 17x27', tipos)).toBeNull()
  })

  it('com tipos cadastrados, o material novo precisa de um; tipo em uso não se exclui', () => {
    const base: BaseDados = { ...inicial, tiposMaterial: tipos }
    expect(salvarMaterial(base, admin, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio).ok).toBe(false)
    const salvo = salvarMaterial(base, admin, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '', tipoId: 't-cim' }, relogio)
    if (!salvo.ok) throw new Error(salvo.erro)
    expect(salvo.base.materiais.at(-1)!.tipoId).toBe('t-cim')
    expect(excluirTipoMaterial(salvo.base, admin, 't-cim').ok).toBe(false)
    expect(excluirTipoMaterial(salvo.base, admin, 't-telha').ok).toBe(true)
    expect(salvarTipoMaterial(base, admin, { nome: 'cimento' }, relogio).ok).toBe(false)
  })

  it('confere os antigos de uma vez e o relatório soma por tipo, sem juntar unidades diferentes', () => {
    const materiais = [{ id: 'm1', nome: 'Cimento CP II', unidade: 'SC', codigoSinapi: null }, { id: 'm2', nome: 'Cimento a granel', unidade: 'T', codigoSinapi: null }]
    const base: BaseDados = { ...inicial, tiposMaterial: tipos, materiais }
    expect(materiaisSemTipo(base)).toHaveLength(2)
    const conferida = classificarMateriais(base, admin, { m1: 't-cim', m2: 't-cim' })
    if (!conferida.ok) throw new Error(conferida.erro)
    const obraId = 'o1'
    const linha = (materialId: string, unidade: string, quantidade: number, precoLiquido: number) => ({ itemId: materialId, materialId, unidade, nome: materialId, quantidade, precoLiquido })
    const comEntrega: BaseDados = {
      ...conferida.base,
      obras: [{ id: obraId, nome: 'Obra 1', cidade: '', uf: 'GO' } as BaseDados['obras'][number]],
      recebimentos: [{ id: 'r1', obraId, numeroPedido: 3, tipo: 'entrega', data: '2026-12-01', itens: [linha('m1', 'SC', 200, 38), linha('m2', 'T', 2, 500)] } as unknown as BaseDados['recebimentos'][number]],
    }
    const relatorio = materiaisPorTipo(comEntrega, obraId)
    expect(relatorio.total).toBe(8600)
    expect(relatorio.tipos).toHaveLength(1)
    expect(relatorio.tipos[0]!.quantidades).toEqual([{ unidade: 'SC', quantidade: 200, valor: 7600 }, { unidade: 'T', quantidade: 2, valor: 1000 }])
    expect(materiaisEmHtml(comEntrega, obraId, '2026-12-26')).toContain('8.600,00')
  })
})
