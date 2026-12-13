import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { registrarGratificacao, registrarPagamentoServico, salvarContratoServico } from '@/domain/equipeTecnica'
import type { Resultado } from '@/domain/operacoes'
import { registrarPagamentoCompra } from '@/domain/pagamentosCompra'
import { filtrarPagamentos, pagamentosDaObra } from '@/domain/pagamentosObra'
import type { BaseDados, PedidoCompra, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { agora: () => '2026-12-13T10:00:00Z', novoId: () => `id-${(contador += 1)}` }
const aceita = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r }
const sem = { comprovante: 'todos' as const, busca: '', etapaId: '', de: '', ate: '' }

describe('pagamentos da obra: empreitada, material e equipe técnica', () => {
  it('lista o material para quem vê pedidos e a equipe técnica só para o administrador, com filtro por tipo', () => {
    const inicial = criarBaseInicial()
    const admin = inicial.usuarios.find((u) => u.administradorGeral)!
    let base: BaseDados = {
      ...inicial,
      obras: [...inicial.obras, { ...inicial.obras[0]!, id: 'obra-1', nome: 'Obra 1' }],
      pessoas: [{ id: 'f1', papeis: ['MATERIAL'], nome: 'Casa do Cimento' } as Pessoa, { id: 'pe1', papeis: ['ENGENHEIRO'], nome: 'Eng Ana' } as Pessoa],
      pedidos: [{ id: 'ped1', obraId: 'obra-1', numero: 1, revisao: 1, situacao: 'aprovado', fornecedorId: 'f1', itens: [{ id: 'i1', materialId: 'm1', nome: 'Cimento', unidade: 'un', quantidade: 10, precoUnitario: 10, destino: null }], desconto: 0, decididoEm: '2026-11-10T10:00:00Z', criadoEm: '2026-11-09T10:00:00Z' } as unknown as PedidoCompra],
    }
    base = aceita(registrarPagamentoCompra(base, admin.id, 'obra-1', 1, { tipo: 'sinal', data: '2026-11-12', valor: 30, observacao: '' }, relogio)).base
    base = aceita(salvarContratoServico(base, admin.id, 'obra-1', { funcao: 'engenheiro', pessoaId: 'pe1', valorMensal: 1000, inicio: '2026-12-10', fim: '2026-12-10', observacao: '' }, relogio)).base
    const contrato = base.contratosServico[0]!
    base = aceita(registrarPagamentoServico(base, admin.id, contrato.id, { data: '2026-12-10', valor: 1000, observacao: '', parcelaId: contrato.parcelas[0]!.id }, relogio)).base
    base = aceita(registrarGratificacao(base, admin.id, contrato.id, { data: '2026-12-11', valor: 200, motivo: 'Obra no prazo' }, relogio)).base

    const semEquipe = pagamentosDaObra(base, 'obra-1')
    expect(semEquipe.map((l) => l.tipo)).toEqual(['material'])
    expect(semEquipe[0]).toMatchObject({ para: 'Casa do Cimento', atividade: 'Pedido 1', parcela: 'Sinal', valor: 30, rota: '/andamento/obra-1/compras/ped1' })

    const todos = pagamentosDaObra(base, 'obra-1', true)
    expect(todos.map((l) => [l.tipo, l.parcela, l.valor])).toEqual([['equipe', 'Gratificação', 200], ['equipe', 'Mês 1', 1000], ['material', 'Sinal', 30]])
    expect(filtrarPagamentos(todos, { ...sem, tipo: 'material' })).toHaveLength(1)
    expect(filtrarPagamentos(todos, { ...sem, tipo: 'equipe' })).toHaveLength(2)
    expect(filtrarPagamentos(todos, { ...sem, busca: 'gratificacao' })).toHaveLength(1)
    expect(filtrarPagamentos(todos, { ...sem, comprovante: 'sem' })).toHaveLength(3)
  })
})
