import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { htmlDoPedido } from '@/domain/pedidoDocumento'
import type { BaseDados, Empresa, Obra, PedidoCompra } from '@/domain/tipos'

const empresa: Empresa = { id: 'e1', tipo: 'SPE', razaoSocial: 'Compradora <Teste>', cnpj: '11222333000181', cidade: 'Goiânia', uf: 'GO', contas: [] }
const obra = { id: 'o1', nome: 'Obra Teste', endereco: 'Rua 1', numero: '10', quadra: '', lote: '', bairro: '', cidade: 'Goiânia', uf: 'GO', cep: '' } as Obra
const pedido = {
  id: 'p1', obraId: 'o1', numero: 3, revisao: 1, fornecedorId: 'f1', desconto: 10, observacao: '',
  itens: [{ id: 'i1', materialId: 'm1', nome: 'Cimento', unidade: 'Saco', quantidade: 10, precoUnitario: 40, destino: { tipo: 'estoque' } }],
  pagamento: { condicaoNome: 'À vista', parcelas: [{ id: 'x', rotulo: 'À vista', naEntrega: false, data: '2026-12-27', valor: 390 }] },
} as unknown as PedidoCompra

describe('documento do pedido de compra', () => {
  const base: BaseDados = { ...criarBaseInicial(), pessoas: [{ id: 'f1', razaoSocial: 'Depósito Teste', nome: '', nomeFantasia: '', cnpj: '', cpf: '', contato: '' } as BaseDados['pessoas'][number]] }

  it('traz o comprador, o fornecedor, os itens, o total e o pagamento, sem o destino interno', () => {
    const html = htmlDoPedido(base, obra, pedido, empresa, '2026-12-27')
    for (const trecho of ['Pedido de compra nº 3', 'Compradora &lt;Teste&gt;', '11.222.333/0001-81', 'Depósito Teste', 'Rua 1, 10', 'Cimento', 'R$', '390,00', 'À vista']) expect(html).toContain(trecho)
    expect(html).not.toContain('Estoque')
  })
})
