import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { comparativoDaObra, materialDoOrcamento, situacaoDoGasto } from '@/domain/comparativo'
import { registrarSaida } from '@/domain/estoque'
import { estruturaVazia } from '@/domain/estrutura'
import { aprovarOrcamentos, enviarParaAprovacao, itemProprio, orcamentoAberto, salvarOrcamento } from '@/domain/orcamento'
import { aprovarPedidos, enviarPedido, salvarMaterial, salvarPedido } from '@/domain/pedidos'
import { registrarRecebimento } from '@/domain/recebimentos'
import { htmlDoComparativo, textoDoComparativo } from '@/domain/relatorioComparativo'
import type { BaseDados, Etapa, ItemPedido, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => `2026-12-10T12:${String(contador % 60).padStart(2, '0')}:00Z` }

function cenario() {
  const inicial = criarBaseInicial()
  const obra = {
    id: 'obra-1', nome: 'Obra 1', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  }
  const etapa = (id: string, nome: string, ordem: number): Etapa => ({ id, obraId: 'obra-1', nome, bloco: '', ordem, peso: 50, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null })
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const fornecedor: Pessoa = {
    id: 'forn', papeis: ['MATERIAL'], tipoPessoa: 'EMPRESA', nome: '', cpf: '', razaoSocial: 'Casa do Construtor', nomeFantasia: '', cnpj: '', inscricao: '',
    contato: '', pix: '', banco: '', agencia: '', conta: '', servicosOuMateriais: '', emiteNf: true, usuarioId: null,
  }
  const base: BaseDados = { ...inicial, usuarios: [...inicial.usuarios, eng], obras: [obra], etapas: [etapa('fund', 'Fundação', 1), etapa('alv', 'Alvenaria', 2)], pessoas: [fornecedor] }
  return { base, eng: 'eng', admin: modelo.id }
}

/** Fundação orçada em R$ 2.000 de material e R$ 500 de mão de obra; Alvenaria sem orçamento. */
function comOrcamento() {
  const { base, eng, admin } = cenario()
  const itens = [
    itemProprio({ id: 'o1', descricao: 'Cimento', unidade: 'SC', quantidade: 50, preco: 40, tipoCusto: 'material' }),
    itemProprio({ id: 'o2', descricao: 'Pedreiro', unidade: 'UN', quantidade: 1, preco: 500, tipoCusto: 'mao_de_obra' }),
  ]
  const s = salvarOrcamento(base, eng, 'fund', 1, { itens, empreitadas: [] }, relogio)
  if (!s.ok) throw new Error(s.erro)
  const e = enviarParaAprovacao(s.base, eng, orcamentoAberto(s.base, 'fund', 1)!.id, relogio)
  if (!e.ok) throw new Error(e.erro)
  const a = aprovarOrcamentos(e.base, admin, [orcamentoAberto(e.base, 'fund', 1)!.id], relogio)
  if (!a.ok) throw new Error(a.erro)
  return { base: a.base, eng, admin }
}

function comRecebimento() {
  const { base, eng, admin } = comOrcamento()
  const m = salvarMaterial(base, eng, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio)
  if (!m.ok) throw new Error(m.erro)
  const itens: ItemPedido[] = [
    { id: 'a', materialId: m.id!, nome: 'Cimento', unidade: 'SC', quantidade: 50, precoUnitario: 32, destino: { tipo: 'estoque' } },
    { id: 'b', materialId: m.id!, nome: 'Areia', unidade: 'M3', quantidade: 10, precoUnitario: 10, destino: { tipo: 'etapa', etapaId: 'fund' } },
  ]
  const s = salvarPedido(m.base, eng, 'obra-1', null, { fornecedorId: 'forn', itens, desconto: 0, observacao: '' }, relogio)
  if (!s.ok) throw new Error(s.erro)
  const e = enviarPedido(s.base, eng, s.id!, relogio)
  if (!e.ok) throw new Error(e.erro)
  const ap = aprovarPedidos(e.base, admin, [s.id!], relogio)
  if (!ap.ok) throw new Error(ap.erro)
  const r = registrarRecebimento(ap.base, eng, 'obra-1', 1, {
    documento: 'nota_fiscal', numeroDocumento: '1', data: '2026-12-10', observacao: '', itens: [{ itemId: 'a', quantidade: 50 }, { itemId: 'b', quantidade: 10 }],
  }, relogio)
  if (!r.ok) throw new Error(r.erro)
  return { base: r.base, eng, admin, materialId: m.id! }
}

describe('orçado × realizado', () => {
  it('o orçado é só o material do orçamento aprovado, sem mão de obra', () => {
    const { base } = comOrcamento()
    const linha = comparativoDaObra(base, 'obra-1').linhas.find((l) => l.etapa.id === 'fund')!
    expect(linha.orcado).toBe(2000)
    expect(materialDoOrcamento(base.orcamentos[0]!)).toBe(2000)
    expect(comparativoDaObra(base, 'obra-1').orcamentoTotal).toBe(2500)
  })

  it('o realizado soma o recebido direto na etapa e o que saiu do estoque, pelo preço médio', () => {
    const { base, eng, materialId } = comRecebimento()
    // Direto na Fundação: 10 x 10 = 100. Estoque: 50 sacos a 32 = 1.600, ainda sem uso.
    const antes = comparativoDaObra(base, 'obra-1')
    expect(antes.linhas[0]).toMatchObject({ realizado: 100, direto: 100, doEstoque: 0, orcado: 2000 })
    expect(antes.emEstoque).toBe(1600)
    const s = registrarSaida(base, eng, 'obra-1', { materialId, etapaId: 'fund', quantidade: 30, data: '2026-12-11', observacao: '' }, relogio)
    if (!s.ok) throw new Error(s.erro)
    const depois = comparativoDaObra(s.base, 'obra-1')
    expect(depois.linhas[0]).toMatchObject({ realizado: 1060, doEstoque: 960, diferenca: 940, percentual: 53 })
    expect(depois.emEstoque).toBe(640)
    expect(depois.realizado).toBe(1060)
  })

  it('classifica o gasto: dentro, perto do limite, acima, sem orçamento', () => {
    expect(situacaoDoGasto(1000, 500)).toBe('dentro')
    expect(situacaoDoGasto(1000, 950)).toBe('atencao')
    expect(situacaoDoGasto(1000, 1000)).toBe('atencao')
    expect(situacaoDoGasto(1000, 1001)).toBe('estourou')
    expect(situacaoDoGasto(0, 10)).toBe('sem_orcamento')
    expect(situacaoDoGasto(1000, 0)).toBe('sem_gasto')
  })

  it('gera o documento e o texto com a nota do que está de fora', () => {
    const { base } = comRecebimento()
    const obra = base.obras[0]!
    const html = htmlDoComparativo(base, obra, '2026-12-10')
    expect(html).toContain('Fundação')
    expect(html).toContain('Só material')
    expect(textoDoComparativo(base, obra, '2026-12-10')).toContain('TOTAL: orçado')
  })
})
