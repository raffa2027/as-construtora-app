import { describe, expect, it } from 'vitest'
import { CONDICOES_INICIAIS, pagamentoDaCondicao } from '@/domain/condicoesPagamento'
import { estruturaVazia } from '@/domain/estrutura'
import { criarBaseInicial } from '@/dados/seed'
import { estoqueDaObra, excluirSaida, gastoDaEtapa, registrarSaida } from '@/domain/estoque'
import { aprovarPedidos, enviarPedido, salvarMaterial, salvarPedido } from '@/domain/pedidos'
import { excluirRecebimento, registrarRecebimento } from '@/domain/recebimentos'
import type { BaseDados, Etapa, ItemPedido, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => `2026-12-10T12:${String(contador % 60).padStart(2, '0')}:00Z` }

function cenario() {
  const inicial = criarBaseInicial()
  const obra = {
    id: 'obra-1', nome: 'obra-1', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  }
  const etapa = (id: string): Etapa => ({ id, obraId: 'obra-1', nome: id, bloco: '', ordem: 1, peso: 50, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null })
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const fornecedor: Pessoa = {
    id: 'forn', papeis: ['MATERIAL'], tipoPessoa: 'EMPRESA', nome: '', cpf: '', razaoSocial: 'Casa do Construtor', nomeFantasia: '', cnpj: '', inscricao: '',
    contato: '', pix: '', banco: '', agencia: '', conta: '', servicosOuMateriais: '', emiteNf: true, usuarioId: null,
  }
  const base: BaseDados = { ...inicial, usuarios: [...inicial.usuarios, eng], obras: [obra], etapas: [etapa('fund'), etapa('alv')], pessoas: [fornecedor] }
  return { base, eng: 'eng', admin: modelo.id }
}

/** Pedido 1: 50 sacos a R$ 32 para o estoque e 10 de areia a R$ 10 direto para a Fundação. */
function pedidoAprovado() {
  const { base, eng, admin } = cenario()
  const m = salvarMaterial(base, eng, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio)
  if (!m.ok) throw new Error(m.erro)
  const itens: ItemPedido[] = [
    { id: 'a', materialId: m.id!, nome: 'Cimento', unidade: 'SC', quantidade: 50, precoUnitario: 32, destino: { tipo: 'estoque' } },
    { id: 'b', materialId: m.id!, nome: 'Areia', unidade: 'M3', quantidade: 10, precoUnitario: 10, destino: { tipo: 'etapa', etapaId: 'fund' } },
  ]
  const s = salvarPedido(m.base, eng, 'obra-1', null, { fornecedorId: 'forn', itens, desconto: 0, observacao: '', pagamento: pagamentoDaCondicao(CONDICOES_INICIAIS[0]!, 1700, '2026-12-01', () => 'par-1') }, relogio)
  if (!s.ok) throw new Error(s.erro)
  const e = enviarPedido(s.base, eng, s.id!, relogio)
  if (!e.ok) throw new Error(e.erro)
  const ap = aprovarPedidos(e.base, admin, [s.id!], relogio)
  if (!ap.ok) throw new Error(ap.erro)
  return { base: ap.base, eng, admin }
}

function receber(base: BaseDados, eng: string, quantidades: Record<string, number>, numero: string, data = '2026-12-10') {
  const r = registrarRecebimento(base, eng, 'obra-1', 1, {
    documento: 'nota_fiscal', numeroDocumento: numero, data, observacao: '', itens: Object.entries(quantidades).map(([itemId, quantidade]) => ({ itemId, quantidade })),
  }, relogio)
  if (!r.ok) throw new Error(r.erro)
  return r.base
}

const saida = (materialId: string, etapaId: string | null, quantidade: number, data = '2026-12-11') => ({ materialId, etapaId, quantidade, data, observacao: '' })

describe('estoque da obra', () => {
  it('só o que foi recebido com destino estoque entra; o destino de etapa é gasto direto', () => {
    const { base, eng } = pedidoAprovado()
    expect(estoqueDaObra(base, 'obra-1').saldos).toEqual([])
    const r = receber(base, eng, { a: 30, b: 10 }, '1')
    const e = estoqueDaObra(r, 'obra-1')
    expect(e.saldos).toHaveLength(1)
    expect(e.saldos[0]).toMatchObject({ nome: 'Cimento', quantidade: 30, valor: 960, precoMedio: 32 })
    expect(gastoDaEtapa(r, 'obra-1', 'fund')).toEqual({ direto: 100, doEstoque: 0, total: 100 })
  })

  it('saída vale o preço médio: 50 sacos, 30 para a Fundação e 20 para a Alvenaria', () => {
    const { base, eng } = pedidoAprovado()
    const r = receber(base, eng, { a: 50 }, '1')
    const materialId = r.materiais[0]!.id
    const s1 = registrarSaida(r, eng, 'obra-1', saida(materialId, 'fund', 30), relogio)
    if (!s1.ok) throw new Error(s1.erro)
    const s2 = registrarSaida(s1.base, eng, 'obra-1', saida(materialId, 'alv', 20), relogio)
    if (!s2.ok) throw new Error(s2.erro)
    expect(gastoDaEtapa(s2.base, 'obra-1', 'fund').doEstoque).toBe(960)
    expect(gastoDaEtapa(s2.base, 'obra-1', 'alv').doEstoque).toBe(640)
    expect(estoqueDaObra(s2.base, 'obra-1').saldos[0]).toMatchObject({ quantidade: 0, valor: 0 })
  })

  it('o preço médio acompanha novas entradas a outro preço', () => {
    const { base, eng } = pedidoAprovado()
    // Entrada 1: 20 sacos a R$ 32 = 640. Depois a revisão não muda o que já entrou.
    const r1 = receber(base, eng, { a: 20 }, '1')
    const materialId = r1.materiais[0]!.id
    const s = registrarSaida(r1, eng, 'obra-1', saida(materialId, 'fund', 10), relogio)
    if (!s.ok) throw new Error(s.erro)
    const r2 = receber(s.base, eng, { a: 30 }, '2', '2026-12-12')
    const saldo = estoqueDaObra(r2, 'obra-1').saldos[0]!
    expect(saldo.quantidade).toBe(40)
    expect(saldo.valor).toBe(1280)
  })

  it('não deixa sair mais do que o saldo, sem etapa da obra, nem sem quantidade', () => {
    const { base, eng } = pedidoAprovado()
    const r = receber(base, eng, { a: 10 }, '1')
    const materialId = r.materiais[0]!.id
    expect(registrarSaida(r, eng, 'obra-1', saida(materialId, 'fund', 11), relogio).ok).toBe(false)
    expect(registrarSaida(r, eng, 'obra-1', saida(materialId, null, 1), relogio).ok).toBe(false)
    expect(registrarSaida(r, eng, 'obra-1', saida(materialId, 'outra', 1), relogio).ok).toBe(false)
    expect(registrarSaida(r, eng, 'obra-1', saida(materialId, 'fund', 0), relogio).ok).toBe(false)
    expect(registrarSaida(r, eng, 'obra-1', saida(materialId, 'fund', 1, '2026-12-01'), relogio).ok).toBe(false)
    expect(registrarSaida(r, eng, 'obra-1', saida(materialId, 'fund', 10), relogio).ok).toBe(true)
  })

  it('só o administrador exclui saída; excluir devolve ao saldo', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = receber(base, eng, { a: 10 }, '1')
    const s = registrarSaida(r, eng, 'obra-1', saida(r.materiais[0]!.id, 'fund', 4), relogio)
    if (!s.ok) throw new Error(s.erro)
    expect(excluirSaida(s.base, eng, s.id!).ok).toBe(false)
    const volta = excluirSaida(s.base, admin, s.id!)
    expect(volta.ok && estoqueDaObra(volta.base, 'obra-1').saldos[0]!.quantidade).toBe(10)
  })

  it('não exclui um recebimento cuja entrada já foi usada em saídas', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = receber(base, eng, { a: 10 }, '1')
    const s = registrarSaida(r, eng, 'obra-1', saida(r.materiais[0]!.id, 'fund', 4), relogio)
    if (!s.ok) throw new Error(s.erro)
    expect(excluirRecebimento(s.base, admin, s.base.recebimentos[0]!.id).ok).toBe(false)
  })

  it('registro de recebimento antigo, sem os dados guardados, usa o pedido', () => {
    const { base, eng } = pedidoAprovado()
    const r = receber(base, eng, { a: 5 }, '1')
    const antigo = { ...r, recebimentos: r.recebimentos.map((x) => ({ ...x, itens: x.itens.map((l) => ({ itemId: l.itemId, quantidade: l.quantidade })) })) }
    expect(estoqueDaObra(antigo, 'obra-1').saldos[0]).toMatchObject({ nome: 'Cimento', quantidade: 5, valor: 160 })
  })
})
