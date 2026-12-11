import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { estruturaVazia } from '@/domain/estrutura'
import { aprovarPedidos, enviarPedido, salvarMaterial, salvarPedido, abrirRevisaoPedido, type EntradaPedido } from '@/domain/pedidos'
import { encerrarPedido, excluirRecebimento, registrarRecebimento, situacaoDoRecebimento, type EntradaRecebimento } from '@/domain/recebimentos'
import type { BaseDados, ItemPedido, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => '2026-12-10T12:00:00.000Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const obra = {
    id: 'obra-1', nome: 'obra-1', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  }
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const fornecedor: Pessoa = {
    id: 'forn', papeis: ['MATERIAL'], tipoPessoa: 'EMPRESA', nome: '', cpf: '', razaoSocial: 'Casa do Construtor', nomeFantasia: '', cnpj: '', inscricao: '',
    contato: '', pix: '', banco: '', agencia: '', conta: '', servicosOuMateriais: '', emiteNf: true, usuarioId: null,
  }
  const base: BaseDados = { ...inicial, usuarios: [...inicial.usuarios, eng], obras: [obra], pessoas: [fornecedor] }
  return { base, eng: 'eng', admin: modelo.id }
}

const item = (id: string, materialId: string, quantidade: number, preco: number, nome = 'Cimento'): ItemPedido => ({ id, materialId, nome, unidade: 'SC', quantidade, precoUnitario: preco, destino: { tipo: 'estoque' } })

function pedidoAprovado(desconto = 0) {
  const { base, eng, admin } = cenario()
  const m = salvarMaterial(base, eng, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio)
  if (!m.ok) throw new Error(m.erro)
  const entrada: EntradaPedido = { fornecedorId: 'forn', itens: [item('a', m.id!, 50, 32), item('b', m.id!, 10, 10, 'Areia')], desconto, observacao: '' }
  const s = salvarPedido(m.base, eng, 'obra-1', null, entrada, relogio)
  if (!s.ok) throw new Error(s.erro)
  const e = enviarPedido(s.base, eng, s.id!, relogio)
  if (!e.ok) throw new Error(e.erro)
  const ap = aprovarPedidos(e.base, admin, [s.id!], relogio)
  if (!ap.ok) throw new Error(ap.erro)
  return { base: ap.base, eng, admin, pedidoId: s.id! }
}

const nota = (itens: EntradaRecebimento['itens'], numero = '123'): EntradaRecebimento => ({ documento: 'nota_fiscal', numeroDocumento: numero, data: '2026-12-10', itens, observacao: '' })

function receber(base: BaseDados, autor: string, entrada: EntradaRecebimento) {
  const r = registrarRecebimento(base, autor, 'obra-1', 1, entrada, relogio)
  if (!r.ok) throw new Error(r.erro)
  return r.base
}

describe('recebimento de pedido aprovado', () => {
  it('recebe em partes: aberto, parcial e fechado ("recebido 30 de 50")', () => {
    const { base, eng } = pedidoAprovado()
    const vigente = () => base.pedidos[0]!
    expect(situacaoDoRecebimento(base, vigente()).estado).toBe('aberto')
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 30 }]))
    const s1 = situacaoDoRecebimento(um, vigente())
    expect(s1.estado).toBe('parcial')
    expect(s1.itens.find((l) => l.item.id === 'a')).toMatchObject({ recebido: 30, pendente: 20 })
    const dois = receber(um, eng, { ...nota([{ itemId: 'a', quantidade: 20 }, { itemId: 'b', quantidade: 10 }], '124') })
    expect(situacaoDoRecebimento(dois, vigente()).estado).toBe('fechado')
  })

  it('não deixa receber mais do que falta, nem repetir o mesmo documento do fornecedor', () => {
    const { base, eng } = pedidoAprovado()
    expect(registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 51 }]), relogio).ok).toBe(false)
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }]))
    expect(registrarRecebimento(um, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 5 }]), relogio).ok).toBe(false)
    expect(registrarRecebimento(um, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 5 }], '999'), relogio).ok).toBe(true)
  })

  it('exige documento, número, data e ao menos um item', () => {
    const { base, eng } = pedidoAprovado()
    const ok = nota([{ itemId: 'a', quantidade: 1 }])
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, documento: null }, relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, numeroDocumento: ' ' }, relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, data: '2026-02-30' }, relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 0 }]), relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, documento: 'pedido_venda' }, relogio).ok).toBe(true)
  })

  it('só pedido aprovado recebe', () => {
    const { base, eng } = cenario()
    expect(registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 1 }]), relogio).ok).toBe(false)
  })

  it('encerrar fecha o pedido com o que chegou; só o administrador desfaz', () => {
    const { base, eng, admin } = pedidoAprovado()
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 30 }]))
    const enc = encerrarPedido(um, eng, 'obra-1', 1, relogio)
    if (!enc.ok) throw new Error(enc.erro)
    expect(situacaoDoRecebimento(enc.base, base.pedidos[0]!).estado).toBe('encerrado')
    expect(registrarRecebimento(enc.base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 1 }], '55'), relogio).ok).toBe(false)
    const registro = enc.base.recebimentos.find((r) => r.tipo === 'encerramento')!
    expect(excluirRecebimento(enc.base, eng, registro.id).ok).toBe(false)
    const volta = excluirRecebimento(enc.base, admin, registro.id)
    expect(volta.ok && situacaoDoRecebimento(volta.base, base.pedidos[0]!).estado).toBe('parcial')
  })

  it('o valor recebido leva o desconto rateado', () => {
    const { base, eng } = pedidoAprovado(180)
    // itens: 50 x 32 = 1600 e 10 x 10 = 100; desconto 180 sobre 1700.
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 50 }]))
    const v = situacaoDoRecebimento(um, base.pedidos[0]!).valorRecebido
    expect(v).toBeGreaterThan(1430)
    expect(v).toBeLessThan(1450)
  })

  it('a revisão não pode tirar item que já chegou nem baixar a quantidade abaixo do recebido', () => {
    const { base, eng, admin } = pedidoAprovado()
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 30 }]))
    const rev = abrirRevisaoPedido(um, eng, 'obra-1', 1, relogio)
    if (!rev.ok) throw new Error(rev.erro)
    const aberta = rev.base.pedidos.find((p) => p.id === rev.id)!
    const itens = (qtd: number | null) => aberta.itens.filter((i) => qtd !== null || i.id !== 'a').map((i) => (i.id === 'a' && qtd !== null ? { ...i, quantidade: qtd } : i))
    const dados = (lista: ItemPedido[]): EntradaPedido => ({ fornecedorId: 'forn', itens: lista, desconto: 0, observacao: '' })
    expect(salvarPedido(rev.base, eng, 'obra-1', 1, dados(itens(20)), relogio).ok).toBe(false)
    expect(salvarPedido(rev.base, eng, 'obra-1', 1, dados(itens(null)), relogio).ok).toBe(false)
    expect(salvarPedido(rev.base, admin, 'obra-1', 1, dados(itens(40)), relogio).ok).toBe(true)
  })
})
