import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import {
  anexarAoPagamentoCompra, comprasAPagarNaEntrega, darBaixaNaCompra, darBaixaNaParcelaDeCompra, desfazerBaixaDaParcelaDeCompra, excluirPagamentoCompra, lancamentosDeMaterial, registrarPagamentoCompra, saldoDoPedido, saldosDosPedidos,
} from '@/domain/pagamentosCompra'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, PedidoCompra, RecebimentoCompra, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { agora: () => '2026-12-13T10:00:00Z', novoId: () => `id-${(contador += 1)}` }
const aceita = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r }

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.perfilId === inicial.perfis.find((p) => p.codigo === 'admin')!.id)!
  const base: BaseDados = {
    ...inicial,
    obras: [...inicial.obras, { ...inicial.obras[0]!, id: 'obra-1', nome: 'Obra 1' }],
    pedidos: [{ id: 'ped1', obraId: 'obra-1', numero: 1, revisao: 1, situacao: 'aprovado', itens: [{ id: 'i1', materialId: 'm1', nome: 'Cimento', unidade: 'un', quantidade: 20, precoUnitario: 10, destino: null }], desconto: 0, decididoEm: '2026-11-10T10:00:00Z', criadoEm: '2026-11-09T10:00:00Z' } as unknown as PedidoCompra],
  }
  return { base, admin }
}
const entrega = (quantidade: number): RecebimentoCompra => ({ id: `r${quantidade}`, obraId: 'obra-1', numeroPedido: 1, tipo: 'entrega', documento: null, numeroDocumento: '1', data: '2026-12-01', itens: [{ itemId: 'i1', quantidade, precoLiquido: 10 }], observacao: '', anexos: [], criadoEm: '', criadoPorId: '', criadoPorNome: '' }) as RecebimentoCompra

describe('pagamento de compra', () => {
  it('sinal e contra a entrega: o a pagar do pedido é o total menos o pago, com trava', () => {
    const { base, admin } = cenario()
    let atual = aceita(registrarPagamentoCompra(base, admin.id, 'obra-1', 1, { tipo: 'sinal', data: '2026-11-12', valor: 50, observacao: '' }, relogio)).base
    expect(saldoDoPedido(atual, atual.pedidos[0]!)).toMatchObject({ total: 200, pago: 50, aPagar: 150 })
    expect(registrarPagamentoCompra(atual, admin.id, 'obra-1', 1, { tipo: 'contra_entrega', data: '2026-12-01', valor: 151, observacao: '' }, relogio).ok).toBe(false)
    expect(registrarPagamentoCompra(atual, admin.id, 'obra-1', 1, { tipo: 'contra_entrega', data: '', valor: 10, observacao: '' }, relogio).ok).toBe(false)
    atual = aceita(registrarPagamentoCompra(atual, admin.id, 'obra-1', 1, { tipo: 'contra_entrega', data: '2026-12-01', valor: 150, observacao: '' }, relogio)).base
    expect(saldoDoPedido(atual, atual.pedidos[0]!).aPagar).toBe(0)
  })

  it('só o administrador paga, e só pedido aprovado', () => {
    const { base, admin } = cenario()
    const outro = base.usuarios.find((u) => u.id !== admin.id)
    if (outro) expect(registrarPagamentoCompra(base, outro.id, 'obra-1', 1, { tipo: 'a_vista', data: '2026-12-01', valor: 10, observacao: '' }, relogio).ok).toBe(false)
    expect(registrarPagamentoCompra({ ...base, pedidos: [] }, admin.id, 'obra-1', 1, { tipo: 'a_vista', data: '2026-12-01', valor: 10, observacao: '' }, relogio).ok).toBe(false)
  })

  it('encerrar o pedido antes de chegar tudo reduz o total ao que chegou', () => {
    const { base, admin } = cenario()
    const comEntrega = { ...base, recebimentos: [entrega(5), { ...entrega(0), id: 'enc', tipo: 'encerramento' as const, itens: [] }] }
    expect(saldoDoPedido(comEntrega, comEntrega.pedidos[0]!)).toMatchObject({ total: 50, recebido: 50, aPagar: 50 })
    const pago = aceita(registrarPagamentoCompra(comEntrega, admin.id, 'obra-1', 1, { tipo: 'a_vista', data: '2026-12-01', valor: 50, observacao: '' }, relogio)).base
    expect(saldosDosPedidos(pago)[0]!.aPagar).toBe(0)
  })

  it('o recebido e não pago aparece para pagar na entrega, e a baixa quita só isso', () => {
    const { base, admin } = cenario()
    let atual: BaseDados = { ...base, recebimentos: [entrega(8)] }
    aceita(registrarPagamentoCompra(atual, admin.id, 'obra-1', 1, { tipo: 'sinal', data: '2026-11-12', valor: 30, observacao: '' }, relogio))
    atual = aceita(registrarPagamentoCompra(atual, admin.id, 'obra-1', 1, { tipo: 'sinal', data: '2026-11-12', valor: 30, observacao: '' }, relogio)).base
    expect(comprasAPagarNaEntrega(atual, admin.id)[0]).toMatchObject({ recebido: 80, pago: 30, aPagarNaEntrega: 50 })
    atual = aceita(darBaixaNaCompra(atual, admin.id, 'obra-1', 1, '2026-12-13', relogio)).base
    expect(comprasAPagarNaEntrega(atual, admin.id)).toHaveLength(0)
    expect(saldoDoPedido(atual, atual.pedidos[0]!)).toMatchObject({ pago: 80, aPagar: 120 })
    expect(darBaixaNaCompra(atual, admin.id, 'obra-1', 1, '2026-12-13', relogio).ok).toBe(false)
  })

  it('o resumo recebe o pago no mês do pagamento e o a pagar no mês da aprovação; excluir devolve o saldo', () => {
    const { base, admin } = cenario()
    const atual = aceita(registrarPagamentoCompra(base, admin.id, 'obra-1', 1, { tipo: 'sinal', data: '2026-11-12', valor: 50, observacao: '' }, relogio))
    expect(lancamentosDeMaterial(atual.base, 'obra-1')).toEqual([{ valor: 50, mes: '2026-11', aPagar: false }, { valor: 150, mes: '2026-11', aPagar: true }])
    const comAnexo = aceita(anexarAoPagamentoCompra(atual.base, admin.id, atual.id!, [{ nomeArquivo: 'c.pdf', mime: 'application/pdf', tamanho: 1, conteudoBase64: 'AA==' } as never], relogio))
    expect(comAnexo.base.pagamentosCompra[0]!.anexos).toHaveLength(1)
    const sem = aceita(excluirPagamentoCompra(atual.base, admin.id, atual.id!))
    expect(saldoDoPedido(sem.base, sem.base.pedidos[0]!).aPagar).toBe(200)
  })
  it('com combinado, o a pagar cai no mês de cada parcela; a da entrega, no mês da primeira entrega', () => {
    const { base } = cenario()
    const plano = { id: 'pl1', obraId: 'obra-1', numeroPedido: 1, condicaoNome: 'Sinal + entrega', parcelas: [
      { id: 'p1', rotulo: 'Sinal', valor: 80, data: '2027-01-15', naEntrega: false },
      { id: 'p2', rotulo: 'Na entrega', valor: 120, data: '', naEntrega: true },
    ] }
    const comPlano: BaseDados = { ...base, planosPagamentoCompra: [plano] }
    expect(lancamentosDeMaterial(comPlano, 'obra-1')).toEqual([{ valor: 80, mes: '2027-01', aPagar: true }, { valor: 120, mes: '2026-11', aPagar: true }])
    const comEntrega: BaseDados = { ...comPlano, recebimentos: [entrega(5)] }
    expect(lancamentosDeMaterial(comEntrega, 'obra-1')[1]).toEqual({ valor: 120, mes: '2026-12', aPagar: true })
  })
  it('desfazer a baixa da parcela apaga só o pagamento ligado a ela; só o administrador', () => {
    const { base, admin } = cenario()
    const plano = { id: 'pl1', obraId: 'obra-1', numeroPedido: 1, condicaoNome: 'Duas', parcelas: [
      { id: 'p1', rotulo: 'Sinal', valor: 80, data: '2026-11-15', naEntrega: false },
      { id: 'p2', rotulo: 'Parcela 2', valor: 120, data: '2026-12-15', naEntrega: false },
    ] }
    const comPlano: BaseDados = { ...base, planosPagamentoCompra: [plano] }
    const paga = aceita(darBaixaNaParcelaDeCompra(comPlano, admin.id, 'obra-1', 1, 'p1', '2026-12-13', relogio)).base
    expect(paga.pagamentosCompra).toHaveLength(1)
    const outro = base.usuarios.find((u) => u.id !== admin.id)
    if (outro) expect(desfazerBaixaDaParcelaDeCompra(paga, outro.id, 'obra-1', 1, 'p1').ok).toBe(false)
    expect(desfazerBaixaDaParcelaDeCompra(paga, admin.id, 'obra-1', 1, 'p2').ok).toBe(false)
    const desfeita = aceita(desfazerBaixaDaParcelaDeCompra(paga, admin.id, 'obra-1', 1, 'p1')).base
    expect(desfeita.pagamentosCompra).toHaveLength(0)
  })
})
