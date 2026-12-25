import { describe, expect, it } from 'vitest'
import { CONDICOES_INICIAIS, pagamentoDaCondicao } from '@/domain/condicoesPagamento'
import { criarBaseInicial } from '@/dados/seed'
import { comparativoDaObra, materialDoOrcamento, situacaoDoGasto } from '@/domain/comparativo'
import {
  anexarAoContrato, aprovarContrato, contratosDaObra, contratosDevolvidos, contratosParaAprovar, contratosSemAnexo, devolverContrato, excluirContrato,
  excluirPagamentoEmpreitada, maoDeObraDaObra, registrarPagamentoEmpreitada, removerAnexoContrato, salvarContrato, type EntradaContrato,
} from '@/domain/empreitadas'
import { registrarSaida } from '@/domain/estoque'
import { estruturaVazia } from '@/domain/estrutura'
import { aprovarOrcamentos, enviarParaAprovacao, itemProprio, orcamentoAberto, salvarOrcamento } from '@/domain/orcamento'
import { aprovarPedidos, enviarPedido, salvarMaterial, salvarPedido } from '@/domain/pedidos'
import { registrarRecebimento } from '@/domain/recebimentos'
import { htmlDoComparativo, textoDoComparativo } from '@/domain/relatorioComparativo'
import type { ArquivoRevisao, BaseDados, Etapa, ItemPedido, Pessoa, Relogio } from '@/domain/tipos'

const ATIVIDADES = [{ id: 'at-1', nome: 'Alvenaria' }, { id: 'at-2', nome: 'Reboco' }]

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
  const s = salvarOrcamento(base, eng, 'fund', 1, { itens, empreitadas: [{ id: 'emp-1', atividade: 'Alvenaria de vedação', valor: 1000, empreiteiroId: null }] }, relogio)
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
  const s = salvarPedido(m.base, eng, 'obra-1', null, { fornecedorId: 'forn', itens, desconto: 0, observacao: '', pagamento: pagamentoDaCondicao(CONDICOES_INICIAIS[0]!, 1700, '2026-12-01', () => 'par-1') }, relogio)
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
  it('o orçado soma material, empreitadas e diárias do orçamento aprovado', () => {
    const { base } = comOrcamento()
    const linha = comparativoDaObra(base, 'obra-1').linhas.find((l) => l.etapa.id === 'fund')!
    expect(linha).toMatchObject({ materialOrcado: 2000, empreitadaOrcada: 1000, diariaOrcada: 500, diariaPaga: 0, orcado: 3500 })
    expect(materialDoOrcamento(base.orcamentos[0]!)).toBe(2000)
    expect(comparativoDaObra(base, 'obra-1').orcamentoTotal).toBe(3500)
  })

  it('o realizado soma o recebido direto na etapa e o que saiu do estoque, pelo preço médio', () => {
    const { base, eng, materialId } = comRecebimento()
    // Direto na Fundação: 10 x 10 = 100. Estoque: 50 sacos a 32 = 1.600, ainda sem uso.
    const antes = comparativoDaObra(base, 'obra-1')
    expect(antes.linhas[0]).toMatchObject({ realizado: 100, direto: 100, doEstoque: 0, orcado: 3500, materialOrcado: 2000 })
    expect(antes.emEstoque).toBe(1600)
    const s = registrarSaida(base, eng, 'obra-1', { materialId, etapaId: 'fund', quantidade: 30, data: '2026-12-11', observacao: '' }, relogio)
    if (!s.ok) throw new Error(s.erro)
    const depois = comparativoDaObra(s.base, 'obra-1')
    expect(depois.linhas[0]).toMatchObject({ realizado: 1060, doEstoque: 960, diferenca: 2440, percentual: 30.3 })
    expect(depois.emEstoque).toBe(640)
    expect(depois.realizado).toBe(1060)
  })

  it('a diária paga na etapa entra no realizado; a que está a pagar, não', () => {
    const { base } = comOrcamento()
    const paga = { id: 'd1', obraId: 'obra-1', etapaId: 'fund', diaria: true as const, valor: 300 }
    const despesas = [paga, { ...paga, id: 'd2', valor: 200, situacao: 'a_pagar' as const }, { ...paga, id: 'd3', valor: 90, diaria: undefined }] as unknown as BaseDados['despesas']
    const linha = comparativoDaObra({ ...base, despesas }, 'obra-1').linhas.find((l) => l.etapa.id === 'fund')!
    expect(linha).toMatchObject({ diariaOrcada: 500, diariaPaga: 300, realizado: 300 })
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
    expect(html).toContain('Empreitadas')
    expect(textoDoComparativo(base, obra, '2026-12-10')).toContain('TOTAL: orçado')
  })

  it('mão de obra por contrato: o engenheiro propõe, o administrador aprova e paga, e o comparativo mostra orçado, contratado e pago', () => {
    const { base, eng, admin } = comOrcamento()
    const empreiteiro: Pessoa = { ...base.pessoas[0]!, id: 'emp', papeis: ['EMPREITEIRO'], razaoSocial: 'João Pedreiro', atividadeIds: ['at-1', 'at-2'] }
    const comEmpreiteiro = { ...base, pessoas: [...base.pessoas, empreiteiro], atividadesEmpreitada: ATIVIDADES }
    const entrada: EntradaContrato = { etapaId: 'fund', atividadeId: 'at-1', detalhe: 'Alvenaria de vedação', empreiteiroId: 'emp', valor: 900, data: '2026-12-10', observacao: ' combinado ', orcamentoEmpreitadaId: 'emp-1' }
    expect(maoDeObraDaObra(comEmpreiteiro, 'obra-1')).toMatchObject({ orcado: 1000, contratado: 0, pago: 0 })

    // O engenheiro propõe: fica aguardando e ainda não conta como contratado.
    const proposta = salvarContrato(comEmpreiteiro, eng, 'obra-1', null, entrada, relogio)
    if (!proposta.ok) throw new Error(proposta.erro)
    const contrato = proposta.base.contratosEmpreitada[0]!
    expect(contrato).toMatchObject({ numero: 1, situacao: 'aguardando', valor: 900, observacao: 'combinado', atividade: 'Alvenaria', atividadeId: 'at-1', detalhe: 'Alvenaria de vedação' })
    expect(maoDeObraDaObra(proposta.base, 'obra-1').contratado).toBe(0)
    expect(registrarPagamentoEmpreitada(proposta.base, admin, 'obra-1', { contratoId: contrato.id, data: '2026-12-11', valor: 100, observacao: '' }, relogio).ok).toBe(false)
    expect(aprovarContrato(proposta.base, eng, contrato.id, relogio).ok).toBe(false)

    // Devolvido, corrigido e aprovado.
    expect(devolverContrato(proposta.base, admin, contrato.id, ' ', relogio).ok).toBe(false)
    const devolvido = devolverContrato(proposta.base, admin, contrato.id, 'Valor alto', relogio)
    if (!devolvido.ok) throw new Error(devolvido.erro)
    expect(devolvido.base.contratosEmpreitada[0]).toMatchObject({ situacao: 'devolvido', motivoDevolucao: 'Valor alto' })
    const corrigido = salvarContrato(devolvido.base, eng, 'obra-1', contrato.id, { ...entrada, valor: 800 }, relogio)
    if (!corrigido.ok) throw new Error(corrigido.erro)
    expect(corrigido.base.contratosEmpreitada[0]).toMatchObject({ situacao: 'aguardando', valor: 800, motivoDevolucao: null })
    const aprovado = aprovarContrato(corrigido.base, admin, contrato.id, relogio)
    if (!aprovado.ok) throw new Error(aprovado.erro)
    expect(maoDeObraDaObra(aprovado.base, 'obra-1')).toMatchObject({ orcado: 1000, contratado: 800, pago: 0 })
    // Depois de aprovado, o engenheiro não mexe mais.
    expect(salvarContrato(aprovado.base, eng, 'obra-1', contrato.id, { ...entrada, valor: 700 }, relogio).ok).toBe(false)

    // Pagamento: só o administrador.
    const pagar = { contratoId: contrato.id, data: '2026-12-11', valor: 300, observacao: ' 1ª ' }
    expect(registrarPagamentoEmpreitada(aprovado.base, eng, 'obra-1', pagar, relogio).ok).toBe(false)
    const p1 = registrarPagamentoEmpreitada(aprovado.base, admin, 'obra-1', pagar, relogio)
    if (!p1.ok) throw new Error(p1.erro)
    expect(contratosDaObra(p1.base, 'obra-1')[0]).toMatchObject({ pago: 300, falta: 500 })
    expect(comparativoDaObra(p1.base, 'obra-1').linhas[0]).toMatchObject({ empreitadaOrcada: 1000, empreitadaContratada: 800, empreitadaPaga: 300, realizado: 300 })
    expect(registrarPagamentoEmpreitada(p1.base, admin, 'obra-1', { ...pagar, valor: 0 }, relogio).ok).toBe(false)
    expect(registrarPagamentoEmpreitada(p1.base, admin, 'obra-1', { ...pagar, data: '2026-02-31' }, relogio).ok).toBe(false)
    // Com pagamento, o valor não cai abaixo do pago e o contrato não é excluído.
    expect(salvarContrato(p1.base, admin, 'obra-1', contrato.id, { ...entrada, valor: 200 }, relogio).ok).toBe(false)
    expect(excluirContrato(p1.base, admin, contrato.id).ok).toBe(false)
    const x = excluirPagamentoEmpreitada(p1.base, admin, p1.base.pagamentosEmpreitada[0]!.id)
    if (!x.ok) throw new Error(x.erro)
    expect(excluirContrato(x.base, eng, contrato.id).ok).toBe(false)
    expect(excluirContrato(x.base, admin, contrato.id).ok).toBe(true)
  })

  it('contrato: o administrador cria já aprovado, valida os dados e cuida do anexo', () => {
    const { base, eng, admin } = comOrcamento()
    const empreiteiro: Pessoa = { ...base.pessoas[0]!, id: 'emp', papeis: ['EMPREITEIRO'], razaoSocial: 'João Pedreiro', atividadeIds: ['at-1', 'at-2'] }
    const b = { ...base, pessoas: [...base.pessoas, empreiteiro], atividadesEmpreitada: [...ATIVIDADES, { id: 'at-3', nome: 'Pintura', inativo: true }] }
    const entrada: EntradaContrato = { etapaId: 'fund', atividadeId: 'at-2', detalhe: '', empreiteiroId: 'emp', valor: 500, data: '2026-12-10', observacao: '', orcamentoEmpreitadaId: null }
    expect(salvarContrato(b, admin, 'obra-1', null, { ...entrada, atividadeId: 'nao-existe' }, relogio).ok).toBe(false)
    expect(salvarContrato(b, admin, 'obra-1', null, { ...entrada, atividadeId: 'at-3' }, relogio).ok).toBe(false)
    expect(salvarContrato(b, admin, 'obra-1', null, { ...entrada, empreiteiroId: 'forn' }, relogio).ok).toBe(false)
    // O empreiteiro precisa executar a atividade do contrato.
    const sem = { ...b, pessoas: b.pessoas.map((pessoa) => (pessoa.id === 'emp' ? { ...pessoa, atividadeIds: ['at-1'] } : pessoa)) }
    const recusado = salvarContrato(sem, admin, 'obra-1', null, entrada, relogio)
    expect(recusado.ok).toBe(false)
    expect(!recusado.ok && recusado.erro).toBe('João Pedreiro não executa Reboco. Inclua a atividade no cadastro dele ou escolha outro empreiteiro.')
    expect(salvarContrato(sem, admin, 'obra-1', null, { ...entrada, atividadeId: 'at-1' }, relogio).ok).toBe(true)
    const nenhuma = { ...b, pessoas: b.pessoas.map((pessoa) => (pessoa.id === 'emp' ? { ...pessoa, atividadeIds: undefined } : pessoa)) }
    expect(salvarContrato(nenhuma, admin, 'obra-1', null, entrada, relogio).ok).toBe(false)
    expect(salvarContrato(b, admin, 'obra-1', null, { ...entrada, valor: 0 }, relogio).ok).toBe(false)
    expect(salvarContrato(b, admin, 'obra-1', null, { ...entrada, etapaId: 'outra' }, relogio).ok).toBe(false)
    expect(salvarContrato(b, admin, 'obra-1', null, { ...entrada, orcamentoEmpreitadaId: 'nao-existe' }, relogio).ok).toBe(false)
    const c = salvarContrato(b, admin, 'obra-1', null, entrada, relogio)
    if (!c.ok) throw new Error(c.erro)
    const contrato = c.base.contratosEmpreitada[0]!
    expect(contrato.situacao).toBe('aprovado')
    expect(contratosSemAnexo(c.base, admin).map((item) => item.id)).toEqual([contrato.id])
    expect(contratosSemAnexo(c.base, eng).map((item) => item.id)).toEqual([contrato.id])
    const arquivo = { nomeArquivo: 'contrato.pdf', mime: 'application/pdf', tamanho: 10, uri: 'file:///c.pdf', conteudoBase64: null, caminhoRemoto: null } as unknown as ArquivoRevisao
    expect(anexarAoContrato(c.base, eng, contrato.id, [], relogio).ok).toBe(false)
    const a = anexarAoContrato(c.base, eng, contrato.id, [arquivo], relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(contratosSemAnexo(a.base, admin)).toHaveLength(0)
    const anexoId = a.base.contratosEmpreitada[0]!.anexos[0]!.id
    expect(removerAnexoContrato(a.base, eng, contrato.id, anexoId).ok).toBe(false)
    expect(removerAnexoContrato(a.base, admin, contrato.id, anexoId).ok).toBe(true)
    // Aguardando e devolvido aparecem para quem decide e para quem propôs.
    const proposta = salvarContrato(b, eng, 'obra-1', null, entrada, relogio)
    if (!proposta.ok) throw new Error(proposta.erro)
    expect(contratosParaAprovar(proposta.base, admin)).toHaveLength(1)
    expect(contratosParaAprovar(proposta.base, eng)).toHaveLength(0)
    const d = devolverContrato(proposta.base, admin, proposta.base.contratosEmpreitada[0]!.id, 'Ajustar', relogio)
    if (!d.ok) throw new Error(d.erro)
    expect(contratosDevolvidos(d.base, eng)).toHaveLength(1)
    expect(contratosDevolvidos(d.base, admin)).toHaveLength(0)
  })
})
