import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import {
  ajustarParcelasDoPedido, aplicarCondicaoAoPedido, completarParcelas, digitadasDepoisDe, dividirIgualmente, pagamentoDaCondicao, excluirCondicaoPagamento, parcelasDeCompraEmAtencao, parcelasDeCompraParaPagar, parcelasDoPlano,
  planoDoPedido, removerCombinadoDoPedido, resumoDaCondicao, salvarCondicaoPagamento,
} from '@/domain/condicoesPagamento'
import type { Resultado } from '@/domain/operacoes'
import { abrirRevisaoPedido, aprovarPedidos, enviarPedido, problemasParaEnviarPedido, salvarMaterial, salvarPedido } from '@/domain/pedidos'
import { comprasAPagarNaEntrega, darBaixaNaParcelaDeCompra, registrarPagamentoCompra, saldoDoPedido } from '@/domain/pagamentosCompra'
import type { BaseDados, PedidoCompra, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { agora: () => '2026-12-13T10:00:00Z', novoId: () => `id-${(contador += 1)}` }
const aceita = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r }

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const base: BaseDados = {
    ...inicial,
    obras: [...inicial.obras, { ...inicial.obras[0]!, id: 'obra-1', nome: 'Obra 1' }],
    pessoas: [{ id: 'f1', papeis: ['MATERIAL'], nome: 'Casa do Cimento' } as Pessoa],
    pedidos: [{ id: 'ped1', obraId: 'obra-1', numero: 1, revisao: 1, situacao: 'aprovado', fornecedorId: 'f1', itens: [{ id: 'i1', materialId: 'm1', nome: 'Cimento', unidade: 'un', quantidade: 10, precoUnitario: 100, destino: null }], desconto: 0, decididoEm: '2026-12-01T10:00:00Z', criadoEm: '2026-11-29T10:00:00Z' } as unknown as PedidoCompra],
  }
  return { base, admin }
}

describe('condições de pagamento', () => {
  it('vem com três condições iniciais e o administrador cadastra novas, com validação', () => {
    const { base, admin } = cenario()
    expect(base.condicoesPagamento.map((c) => c.nome)).toEqual(['À vista', 'Contra a entrega', 'Sinal + contra a entrega'])
    const nova = aceita(salvarCondicaoPagamento(base, admin.id, { nome: 'Sinal + 30 dias', parcelas: [{ tipo: 'aprovacao', dias: 0 }, { tipo: 'dias', dias: 30 }] }, relogio)).base
    expect(resumoDaCondicao(nova.condicoesPagamento[3]!)).toBe('Sinal / 30 dias')
    expect(salvarCondicaoPagamento(nova, admin.id, { nome: 'sinal + 30 DIAS', parcelas: [{ tipo: 'entrega', dias: 0 }] }, relogio).ok).toBe(false)
    expect(salvarCondicaoPagamento(base, admin.id, { nome: 'X', parcelas: [{ tipo: 'dias', dias: 30 }] }, relogio).ok).toBe(false)
    expect(salvarCondicaoPagamento(base, admin.id, { nome: '', parcelas: [{ tipo: 'entrega', dias: 0 }] }, relogio).ok).toBe(false)
    expect(salvarCondicaoPagamento(base, 'ninguem', { nome: 'Y', parcelas: [{ tipo: 'entrega', dias: 0 }] }, relogio).ok).toBe(false)
    expect(aceita(excluirCondicaoPagamento(nova, admin.id, nova.condicoesPagamento[3]!.id)).base.condicoesPagamento).toHaveLength(3)
  })

  it('divide igualmente e a última parcela absorve os centavos', () => {
    expect(dividirIgualmente(100, 3)).toEqual([33.33, 33.33, 33.34])
    expect(dividirIgualmente(1000, 2)).toEqual([500, 500])
    expect(dividirIgualmente(0, 2)).toEqual([])
  })

  it('aplica a condição ao pedido, ajusta as parcelas e cobra na entrega só depois que o material chega', () => {
    const { base: inicial, admin } = cenario()
    let base = aceita(salvarCondicaoPagamento(inicial, admin.id, { nome: 'Sinal + 30 dias', parcelas: [{ tipo: 'aprovacao', dias: 0 }, { tipo: 'dias', dias: 30 }] }, relogio)).base
    const condicaoId = base.condicoesPagamento.find((c) => c.nome === 'Sinal + 30 dias')!.id
    base = aceita(aplicarCondicaoAoPedido(base, admin.id, 'obra-1', 1, condicaoId, relogio)).base
    const plano = planoDoPedido(base, 'obra-1', 1)!
    expect(plano.parcelas.map((p) => [p.rotulo, p.valor, p.data])).toEqual([['Sinal', 500, '2026-12-01'], ['30 dias', 500, '2026-12-31']])

    expect(ajustarParcelasDoPedido(base, admin.id, 'obra-1', 1, [{ id: plano.parcelas[0]!.id, valor: 300, data: '2026-12-01' }]).ok).toBe(false)
    base = aceita(ajustarParcelasDoPedido(base, admin.id, 'obra-1', 1, [{ id: plano.parcelas[0]!.id, valor: 300, data: '2026-12-05' }, { id: plano.parcelas[1]!.id, valor: 700, data: '2027-01-10' }])).base
    expect(planoDoPedido(base, 'obra-1', 1)!.parcelas.map((p) => [p.valor, p.data])).toEqual([[300, '2026-12-05'], [700, '2027-01-10']])

    // Paga o sinal pela parcela: pago, saldo do pedido e Contas a pagar refletem.
    base = aceita(darBaixaNaParcelaDeCompra(base, admin.id, 'obra-1', 1, plano.parcelas[0]!.id, '2026-12-05', relogio)).base
    expect(base.pagamentosCompra[0]).toMatchObject({ tipo: 'parcela', valor: 300, parcelaId: plano.parcelas[0]!.id })
    expect(saldoDoPedido(base, base.pedidos[0]!)).toMatchObject({ pago: 300, aPagar: 700 })
    const linhas = parcelasDoPlano(base, planoDoPedido(base, 'obra-1', 1)!, '2026-12-13')
    expect(linhas.map((l) => [l.situacao, l.falta])).toEqual([['paga', 0], ['a_pagar', 700]])
    expect(parcelasDeCompraParaPagar(base, admin.id, '2026-12-13')).toHaveLength(2)
    expect(parcelasDeCompraEmAtencao(base, admin.id, '2026-12-13')).toHaveLength(0)
    expect(parcelasDeCompraEmAtencao(base, admin.id, '2027-01-12').map((l) => l.situacao)).toEqual(['atrasada'])

    // Pagar mais do que falta na parcela é recusado, e o combinado não pode mudar de condição com pagamento ligado.
    expect(registrarPagamentoCompra(base, admin.id, 'obra-1', 1, { tipo: 'parcela', parcelaId: plano.parcelas[1]!.id, data: '2026-12-20', valor: 800, observacao: '' }, relogio).ok).toBe(false)
    expect(aplicarCondicaoAoPedido(base, admin.id, 'obra-1', 1, condicaoId, relogio).ok).toBe(false)
    expect(removerCombinadoDoPedido(base, admin.id, 'obra-1', 1).ok).toBe(false)
    expect(comprasAPagarNaEntrega(base, admin.id)).toEqual([])
  })

  it('parcela na entrega só aparece quando chegou material, e pagamento avulso antigo abate as parcelas', () => {
    const { base: inicial, admin } = cenario()
    let base = aceita(registrarPagamentoCompra(inicial, admin.id, 'obra-1', 1, { tipo: 'sinal', data: '2026-12-02', valor: 200, observacao: '' }, relogio)).base
    base = aceita(aplicarCondicaoAoPedido(base, admin.id, 'obra-1', 1, 'cp-sinal-entrega', relogio)).base
    const linhas = parcelasDoPlano(base, planoDoPedido(base, 'obra-1', 1)!, '2026-12-13')
    expect(linhas.map((l) => [l.parcela.rotulo, l.pago, l.falta])).toEqual([['Sinal', 200, 300], ['Na entrega', 0, 500]])
    expect(linhas[1]!.parcela).toMatchObject({ naEntrega: true, data: '' })
    // Sem material recebido, a parcela da entrega não entra em Contas a pagar.
    expect(parcelasDeCompraParaPagar(base, admin.id, '2026-12-13').map((l) => l.parcela.rotulo)).toEqual(['Sinal'])
    expect(aceita(removerCombinadoDoPedido(base, admin.id, 'obra-1', 1)).base.planosPagamentoCompra).toEqual([])
  })

  it('o pedido novo só grava com a condição; ao aprovar, as parcelas viram o combinado', () => {
    const { base: inicial, admin } = cenario()
    const material = aceita(salvarMaterial({ ...inicial, pedidos: [] }, admin.id, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio))
    const itens = [{ id: 'it1', materialId: material.id!, nome: 'Cimento', unidade: 'SC', quantidade: 10, precoUnitario: 100, destino: { tipo: 'estoque' as const } }]
    const entrada = { fornecedorId: 'f1', itens, desconto: 0, observacao: '', pagamento: null }
    const comFornecedor = { ...material.base, pessoas: inicial.pessoas }
    const recusado = salvarPedido(comFornecedor, admin.id, 'obra-1', null, entrada, relogio)
    expect(recusado.ok).toBe(false)
    expect(recusado.ok === false && recusado.erros?.condicao).toBeTruthy()

    const sinal30 = { id: 'cp-x', nome: 'Sinal + 30 dias', parcelas: [{ tipo: 'aprovacao' as const, dias: 0 }, { tipo: 'dias' as const, dias: 30 }] }
    const pagamento = pagamentoDaCondicao(sinal30, 1000, '2026-12-01', () => relogio.novoId())
    expect(pagamento.parcelas.map((p) => [p.rotulo, p.valor, p.data])).toEqual([['Sinal', 500, '2026-12-01'], ['30 dias', 500, '2026-12-31']])
    // Data inválida não grava.
    expect(salvarPedido(comFornecedor, admin.id, 'obra-1', null, { ...entrada, pagamento: { ...pagamento, parcelas: [{ ...pagamento.parcelas[0]!, data: 'x' }, pagamento.parcelas[1]!] } }, relogio).ok).toBe(false)

    const gravado = aceita(salvarPedido(comFornecedor, admin.id, 'obra-1', null, { ...entrada, pagamento }, relogio))
    // Soma diferente do total: grava como rascunho, mas não envia.
    const torta = aceita(salvarPedido(gravado.base, admin.id, 'obra-1', 1, { ...entrada, pagamento: { ...pagamento, parcelas: [{ ...pagamento.parcelas[0]!, valor: 400 }, pagamento.parcelas[1]!] } }, relogio))
    expect(problemasParaEnviarPedido(torta.base.pedidos[0]!, torta.base).some((x) => x.includes('somam'))).toBe(true)
    expect(enviarPedido(torta.base, admin.id, gravado.id!, relogio).ok).toBe(false)

    const enviado = aceita(enviarPedido(gravado.base, admin.id, gravado.id!, relogio))
    const aprovado = aceita(aprovarPedidos(enviado.base, admin.id, [gravado.id!], relogio)).base
    const plano = planoDoPedido(aprovado, 'obra-1', 1)!
    expect(plano.condicaoNome).toBe('Sinal + 30 dias')
    expect(plano.parcelas.map((p) => [p.valor, p.data])).toEqual([[500, '2026-12-01'], [500, '2026-12-31']])

    // A revisão parte do combinado vigente.
    const revisao = aceita(abrirRevisaoPedido(aprovado, admin.id, 'obra-1', 1, relogio))
    expect(revisao.base.pedidos.find((p) => p.id === revisao.id)!.pagamento?.parcelas).toHaveLength(2)
  })
})

describe('parcelas que acompanham o total', () => {
  it('a outra parcela absorve a diferença', () => {
    expect(completarParcelas(3480, [1000, null], [1740, 1740])).toEqual([1000, 2480])
    expect(completarParcelas(3480, [null, 3000], [1740, 1740])).toEqual([480, 3000])
  })
  it('divide o resto entre as livres e não zera quando o valor passa do total', () => {
    expect(completarParcelas(100, [40, null, null], [])).toEqual([40, 30, 30])
    expect(completarParcelas(3480, [4000, null], [1740, 1740])).toEqual([4000, 1740])
  })
  it('libera a digitada há mais tempo quando não sobra parcela livre', () => {
    expect(digitadasDepoisDe([], 'a', ['a', 'b'])).toEqual(['a'])
    expect(digitadasDepoisDe(['a'], 'b', ['a', 'b'])).toEqual(['b'])
    expect(digitadasDepoisDe(['a'], 'b', ['a', 'b', 'c'])).toEqual(['a', 'b'])
    expect(digitadasDepoisDe(['a', 'b'], 'c', ['a', 'b', 'c'])).toEqual(['b', 'c'])
    expect(digitadasDepoisDe([], 'b', ['a', 'b'], ['a'])).toEqual(['b'])
  })
})

describe('resumoDaCondicao', () => {
  const de = (...parcelas: [('aprovacao' | 'entrega' | 'dias'), number?][]) => resumoDaCondicao({ id: 'c', nome: 'x', parcelas: parcelas.map(([tipo, dias]) => ({ tipo, dias: dias ?? 0 })) })

  it('escreve a condição na forma curta', () => {
    expect(de(['aprovacao'])).toBe('À vista')
    expect(de(['entrega'])).toBe('Na entrega')
    expect(de(['aprovacao'], ['dias', 30], ['dias', 60], ['dias', 90])).toBe('Sinal / 30 / 60 / 90 dias')
    expect(de(['dias', 30], ['dias', 60], ['dias', 90])).toBe('30 / 60 / 90 dias')
    expect(de(['aprovacao'], ['entrega'])).toBe('Sinal / Entrega')
    expect(de(['aprovacao'], ['dias', 30], ['entrega'])).toBe('Sinal / 30 dias / Entrega')
  })
})
