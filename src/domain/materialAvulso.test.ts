import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { excluirDespesa, salvarDespesa, type EntradaDespesa } from '@/domain/despesas'
import { estoqueDaObra, gastoDaEtapa, registrarSaida } from '@/domain/estoque'
import { materiaisPorTipo } from '@/domain/materiaisPorTipo'
import { ID_CATEGORIA_MATERIAL_AVULSO } from '@/domain/materialAvulso'
import type { BaseDados, Relogio } from '@/domain/tipos'

const inicial = criarBaseInicial()
const admin = inicial.usuarios.find((usuario) => usuario.administradorGeral)!.id
let numero = 0
const relogio = { agora: () => '2026-12-26T10:00:00.000Z', novoId: () => `n${++numero}` } as Relogio
const base: BaseDados = {
  ...inicial,
  obras: [{ id: 'o1', nome: 'Obra 1', status: 'EM EXECUÇÃO' } as BaseDados['obras'][number]],
  etapas: [{ id: 'e1', obraId: 'o1', nome: 'Alvenaria', ordem: 1 } as BaseDados['etapas'][number]],
  materiais: [{ id: 'm1', nome: 'Cimento', unidade: 'SC', codigoSinapi: null }, { id: 'm2', nome: 'Areia', unidade: 'M3', codigoSinapi: null }],
  gruposDespesa: [{ id: 'gd-materiais', nome: 'Compra de materiais', uso: 'obra' }],
  categoriasDespesa: [{ id: ID_CATEGORIA_MATERIAL_AVULSO, grupoId: 'gd-materiais', nome: 'Material avulso' }],
}
const entrada: EntradaDespesa = {
  categoriaId: ID_CATEGORIA_MATERIAL_AVULSO, descricao: '', valor: 112, data: '2026-12-20', recebedor: 'Depósito', etapaId: null, observacao: '',
  materiais: [{ materialId: 'm1', quantidade: 1, valor: 42, destino: { tipo: 'etapa', etapaId: 'e1' } }, { materialId: 'm2', quantidade: 0.5, valor: 70, destino: { tipo: 'estoque' } }],
}

describe('material avulso', () => {
  it('exige material e destino, e a prazo só por pedido', () => {
    expect(salvarDespesa(base, admin, 'o1', null, { ...entrada, materiais: [] }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, admin, 'o1', null, { ...entrada, materiais: [{ materialId: 'm1', quantidade: 1, valor: 112, destino: null }] }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, admin, 'o1', null, { ...entrada, aPagar: true, vencimento: '2026-12-30' }, relogio).ok).toBe(false)
  })

  it('entra na etapa, no estoque e no relatório por tipo; o que já saiu do estoque trava a exclusão', () => {
    const salva = salvarDespesa(base, admin, 'o1', null, entrada, relogio)
    if (!salva.ok) throw new Error(salva.erro)
    expect(gastoDaEtapa(salva.base, 'o1', 'e1').direto).toBe(42)
    expect(estoqueDaObra(salva.base, 'o1').saldos).toMatchObject([{ materialId: 'm2', quantidade: 0.5, valor: 70 }])
    const relatorio = materiaisPorTipo(salva.base, 'o1')
    expect(relatorio.total).toBe(112)
    expect(relatorio.avulso.valor).toBe(0)
    const saida = registrarSaida(salva.base, admin, 'o1', { materialId: 'm2', etapaId: 'e1', quantidade: 0.5, data: '2026-12-21', observacao: '' }, relogio)
    if (!saida.ok) throw new Error(saida.erro)
    expect(excluirDespesa(saida.base, admin, salva.id!).ok).toBe(false)
    expect(excluirDespesa(salva.base, admin, salva.id!).ok).toBe(true)
  })
})
