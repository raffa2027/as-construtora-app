import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { darBaixa } from '@/domain/despesas'
import { incluirCategoriasDeVendas } from '@/domain/categoriasDespesa'
import { etapasAtivas, salvarConfiguracaoDeVendas } from '@/domain/empresas'
import { carneEmHtml, montarCarne } from '@/domain/carne'
import { resultadoCompleto, resultadoDaObra } from '@/domain/resultado'
import { agruparPorMes, agruparPorObra, filtrarFluxo, fluxoFinanceiro, periodoDoAtalho, totaisDoFluxo } from '@/domain/fluxo'
import { montarPromissorias, promissoriasEmHtml, MODELO_PADRAO_DA_PROMISSORIA } from '@/domain/promissorias'
import { custoDaObra } from '@/domain/custoDaObra'
import { custoEmHtml } from '@/domain/relatorioCusto'
import { resultadoEmHtml } from '@/domain/relatorioResultado'
import { contratoEmHtml, inteiroPorExtenso, MODELO_PADRAO_DO_CONTRATO, montarContrato, valorPorExtenso } from '@/domain/contratoDivida'
import {
  anexarNaVenda, completarRecebimentoDaCaixa, definirAliquotaDoRet, definirCredorDoExtra, baixarParcelaDoExtra, totalBaixadoDoExtra, contasAReceber, textoDaEtapaAtual, categoriasDeCustoDaVenda, documentosDeVendas, compradoresDaVenda, diferencaDaVenda, dividirEmParcelas, parcelasDoExtraEmAtraso, receberParcelaDoExtra, removerExtraDoCliente, salvarExtraDoCliente, totalRecebidoDoExtra, definirCorretorDaVenda, definirValorDaUnidade, iniciarVenda, comissaoDaVenda, custosDaUnidade, definirComissaoDaVenda, gerarContaDaComissao, lancarCustoDaVenda, totalDeCustosDaUnidade, definirValorDaCaixa, desfazerUltimaEtapa, desistirDaVenda, laudosParaAvisar, linhasDeVendas, podeLancarVendas, proximaEtapa, registrarEtapa, reservarUnidade, resumoDeVendas,
  salvarClienteDaVenda, salvarLaudo, salvarMatricula, situacaoDaVenda, situacaoDoLaudo, somarMeses, vendaAtiva, type EntradaLaudo,
} from '@/domain/vendas'
import type { BaseDados, Pessoa, Relogio, Unidade } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-10T12:00:00.000Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfilEng = inicial.perfis.find((p) => p.codigo === 'engenheiro')!
  const perfilEnc = inicial.perfis.find((p) => p.codigo === 'encarregado')!
  const eng = { ...admin, id: 'eng', nome: 'Yuri', administradorGeral: false, perfilId: perfilEng.id, obraIds: ['o1'] }
  const enc = { ...admin, id: 'enc', nome: 'Enc', administradorGeral: false, perfilId: perfilEnc.id, obraIds: ['o1'] }
  const obra = { ...inicial.obras[0]!, id: 'o1', nome: 'Obra 1' }
  const unidade = (id: string, numero: string): Unidade => ({ id, obraId: 'o1', bloco: '', andar: '1º', numero, caracteristicas: '', andarOuBloco: '', tipologia: '', area: 48, valorPedido: null, dataDisponibilidade: null, valoresCampos: [] })
  const corretor: Pessoa = {
    id: 'c1', papeis: ['CORRETOR'], tipoPessoa: 'PF', nome: 'Carlos', cpf: '39053344705', razaoSocial: '', nomeFantasia: '', cnpj: '', inscricao: '', contato: '', pix: '', banco: '', agencia: '', conta: '',
    servicosOuMateriais: '', emiteNf: false, usuarioId: null, comissaoPercentual: 3,
  }
  const empresa = { id: 'e1', tipo: 'SPE' as const, razaoSocial: 'SPE Tabata Ltda', cnpj: '11222333000181', contas: [{ id: 'cta1', apelido: 'Conta SPE', banco: 'Caixa', agencia: '1234', conta: '5678-9', tipoConta: 'CORRENTE' as const, pix: '' }] }
  // Estes testes são de uma empresa que liberou Lançar em vendas para o engenheiro; de fábrica ele só vê.
  const perfis = inicial.perfis.map((p) => (p.id === perfilEng.id ? { ...p, permissoes: { ...p.permissoes, vendas: { ...p.permissoes.vendas, lancar: true } } } : p))
  const base: BaseDados = { ...inicial, perfis, empresas: [empresa], usuarios: [...inicial.usuarios, eng, enc], obras: [obra], unidades: [unidade('u1', '101'), unidade('u2', '102')], pessoas: [corretor] }
  return { base, admin: admin.id, eng: 'eng', enc: 'enc' }
}

const laudo = (extra: Partial<EntradaLaudo> = {}): EntradaLaudo => ({ vistoriaSolicitadaEm: '01/11/2026', guiaPagaEm: '03/11/2026', vistoriaEm: '08/11/2026', acompanhouNome: 'Yuri', laudoEm: '15/11/2026', observacao: '', anexosNovos: [], ...extra })

/** A venda só conclui com laudo e matrícula: completa o que o teste não registrou. */
function comDocumentos(base: BaseDados): BaseDados {
  return {
    ...base,
    laudosUnidade: base.laudosUnidade.some((item) => item.unidadeId === 'u1') ? base.laudosUnidade : [...base.laudosUnidade, { id: 'u1', unidadeId: 'u1', obraId: 'o1', laudoEm: '2026-11-15', validadeAte: '2027-05-15', anexos: [] } as never],
    matriculasUnidade: base.matriculasUnidade.some((item) => item.unidadeId === 'u1') ? base.matriculasUnidade : [...base.matriculasUnidade, { id: 'u1', unidadeId: 'u1', obraId: 'o1', numero: '1', anexos: [] } as never],
  }
}

function reservada() {
  const c = cenario()
  const r = reservarUnidade(c.base, c.eng, 'u1', { corretorId: 'c1', interessado: 'Maria', observacao: '' }, relogio)
  if (!r.ok) throw new Error(r.erro)
  return { ...c, base: r.base, vendaId: r.id! }
}

describe('permissões de vendas', () => {
  it('administrador e engenheiro lançam; encarregado não', () => {
    const { base, admin, eng, enc } = cenario()
    expect(podeLancarVendas(base, admin, 'o1')).toBe(true)
    expect(podeLancarVendas(base, eng, 'o1')).toBe(true)
    expect(podeLancarVendas(base, enc, 'o1')).toBe(false)
  })
})

describe('laudo da unidade', () => {
  it('soma 6 meses de validade quando não se informa, e classifica a situação', () => {
    expect(somarMeses('2026-08-31', 6)).toBe('2027-02-28')
    const { base, eng } = cenario()
    const r = salvarLaudo(base, eng, 'u1', laudo(), relogio)
    if (!r.ok) throw new Error(r.erro)
    const salvo = r.base.laudosUnidade[0]!
    expect(salvo.validadeAte).toBe('2027-05-15')
    expect(situacaoDoLaudo(salvo, '2026-12-17')).toBe('valido')
    expect(situacaoDoLaudo(salvo, '2027-04-20')).toBe('vencendo')
    expect(situacaoDoLaudo(salvo, '2027-05-16')).toBe('vencido')
    expect(situacaoDoLaudo(undefined, '2026-12-17')).toBe('sem_laudo')
  })
  it('guarda o valor do laudo e recusa valor zerado', () => {
    const { base, eng } = cenario()
    const r = salvarLaudo(base, eng, 'u1', laudo({ valor: 190000 }), relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.laudosUnidade.find((item) => item.unidadeId === 'u1')?.valor).toBe(190000)
    expect(salvarLaudo(base, eng, 'u1', laudo({ valor: 0 }), relogio).ok).toBe(false)
  })

  it('confere a ordem das datas e sempre calcula a validade em seis meses', () => {
    const { base, eng } = cenario()
    expect(salvarLaudo(base, eng, 'u1', laudo({ vistoriaEm: '01/10/2026' }), relogio).ok).toBe(false)
    const r = salvarLaudo(base, eng, 'u1', laudo({ vistoriaSolicitadaEm: '01/08/2026', guiaPagaEm: '03/08/2026', vistoriaEm: '08/08/2026', laudoEm: '31/08/2026' }), relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.laudosUnidade[0]!.validadeAte).toBe('2027-02-28')
    const semLaudo = salvarLaudo(base, eng, 'u1', laudo({ laudoEm: '' }), relogio)
    if (!semLaudo.ok) throw new Error(semLaudo.erro)
    expect(semLaudo.base.laudosUnidade[0]!.validadeAte).toBeNull()
  })
  it('avisa laudo vencendo ou vencido, e para quando a venda conclui', () => {
    const { base, eng } = cenario()
    const r = salvarLaudo(base, eng, 'u1', laudo(), relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(laudosParaAvisar(r.base, eng, '2026-12-17')).toHaveLength(0)
    expect(laudosParaAvisar(r.base, eng, '2027-05-01')).toHaveLength(1)
    expect(laudosParaAvisar(r.base, 'enc', '2027-05-01')).toHaveLength(0)
  })
})

describe('alerta do laudo', () => {
  it('aparece na lista de alertas de quem vê vendas, com o prazo', () => {
    const { base, eng, admin } = cenario()
    const r = salvarLaudo(base, eng, 'u1', laudo(), relogio)
    if (!r.ok) throw new Error(r.erro)
    const perfilEng = r.base.perfis.find((p) => p.codigo === 'engenheiro')!
    const usuarioEng = r.base.usuarios.find((u) => u.id === eng)!
    expect(alertasDoUsuario(r.base, usuarioEng, perfilEng, '2026-12-17').some((a) => a.id.startsWith('laudo-'))).toBe(false)
    const vencendo = alertasDoUsuario(r.base, usuarioEng, perfilEng, '2027-05-01').find((a) => a.id.startsWith('laudo-'))
    expect(vencendo).toMatchObject({ rotulo: 'Laudo vencendo', grave: false })
    const vencido = alertasDoUsuario(r.base, usuarioEng, perfilEng, '2027-05-20').find((a) => a.id.startsWith('laudo-'))
    expect(vencido).toMatchObject({ rotulo: 'Laudo vencido', grave: true })
    expect(admin).toBeTruthy()
  })
})

describe('venda da unidade', () => {
  it('reserva só com corretor e nome, uma vez por unidade, e copia a comissão do corretor', () => {
    const { base, eng } = cenario()
    expect(reservarUnidade(base, eng, 'u1', { corretorId: null, interessado: 'Maria', observacao: '' }, relogio).ok).toBe(false)
    expect(reservarUnidade(base, eng, 'u1', { corretorId: 'c1', interessado: '', observacao: '' }, relogio).ok).toBe(false)
    const r = reservarUnidade(base, eng, 'u1', { corretorId: 'c1', interessado: 'Maria', observacao: '' }, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(situacaoDaVenda(vendaAtiva(r.base, 'u1'))).toBe('reservada')
    expect(vendaAtiva(r.base, 'u1')!.comissaoPercentual).toBe(3)
    expect(reservarUnidade(r.base, eng, 'u1', { corretorId: 'c1', interessado: 'João', observacao: '' }, relogio).ok).toBe(false)
    expect(reservarUnidade(base, 'enc', 'u1', { corretorId: 'c1', interessado: 'Maria', observacao: '' }, relogio).ok).toBe(false)
  })

  it('anda pelas etapas em ordem; a minuta pede o comprador e o valor da Caixa', () => {
    const { base, eng, vendaId } = reservada()
    const etapa = (b: BaseDados, chave: Parameters<typeof registrarEtapa>[3]['chave'], data = '10/12/2026') => registrarEtapa(comDocumentos(b), eng, vendaId, { chave, data, observacao: '' }, relogio)
    expect(etapa(base, 'minuta').ok).toBe(false)
    let atual = base
    for (const chave of ['documentos', 'conformidade', 'conforme'] as const) {
      const r = etapa(atual, chave)
      if (!r.ok) throw new Error(r.erro)
      atual = r.base
    }
    expect(situacaoDaVenda(vendaAtiva(atual, 'u1'))).toBe('em_andamento')
    expect(etapa(atual, 'minuta').ok).toBe(false)
    const minuta = (cliente: { nome: string; cpf: string; telefone: string; email: string }, valorCaixa: number | null = 150000) => registrarEtapa(atual, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente, valorCaixa }, relogio)
    expect(minuta({ nome: '', cpf: '111', telefone: '1', email: 'x' }).ok).toBe(false)
    expect(minuta({ nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '' }, null).ok).toBe(false)
    const maria = { nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: 'maria@exemplo.com', estadoCivil: 'casado(a)', identidade: '1.521.945 SSP/DF' }
    const comMesmoCpf = registrarEtapa(atual, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente: maria, segundoComprador: { ...maria, nome: 'Outro' }, valorCaixa: 150000 }, relogio)
    expect(comMesmoCpf.ok).toBe(false)
    const comSegundoRuim = registrarEtapa(atual, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente: maria, segundoComprador: { nome: '', cpf: '', telefone: '', email: '' }, valorCaixa: 150000 }, relogio)
    expect(comSegundoRuim.ok).toBe(false)
    if (!comSegundoRuim.ok) expect(comSegundoRuim.erros).toHaveProperty(['segundo.nome'])
    const m = registrarEtapa(atual, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente: maria, segundoComprador: { nome: 'João Silva', cpf: '529.982.247-25', telefone: '(62) 98888-1111', email: '', profissao: 'marceneiro' }, valorCaixa: 150000 }, relogio)
    if (!m.ok) throw new Error(m.erro)
    atual = m.base
    expect(compradoresDaVenda(vendaAtiva(atual, 'u1')!).map((item) => item.nome)).toEqual(['Maria Silva', 'João Silva'])
    expect(vendaAtiva(atual, 'u1')!.cliente).toMatchObject({ estadoCivil: 'casado(a)', identidade: '1.521.945 SSP/DF' })
    const semSegundo = salvarClienteDaVenda(atual, eng, vendaId, maria, null)
    if (!semSegundo.ok) throw new Error(semSegundo.erro)
    expect(compradoresDaVenda(vendaAtiva(semSegundo.base, 'u1')!)).toHaveLength(1)
    expect(salvarClienteDaVenda(atual, eng, vendaId, maria, { ...maria }).ok).toBe(false)
    expect(vendaAtiva(atual, 'u1')!.cliente).toMatchObject({ nome: 'Maria Silva', cpf: '39053344705' })
    expect(textoDaEtapaAtual(vendaAtiva(atual, 'u1'))).toBe('Etapa 4 de 10: Contrato assinado')
    expect(vendaAtiva(atual, 'u1')!.valorCaixa).toBe(150000)
    expect(salvarClienteDaVenda(atual, eng, vendaId, { nome: 'Maria S. Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '' }).ok).toBe(true)
    expect(vendaAtiva(atual, 'u1')!.cliente).toMatchObject({ nome: 'Maria Silva', cpf: '39053344705' })
    for (const chave of ['itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento'] as const) {
      const r = etapa(atual, chave)
      if (!r.ok) throw new Error(r.erro)
      atual = r.base
    }
    expect(proximaEtapa(vendaAtiva(atual, 'u1')!)).toBe('recebido')
    const v = definirValorDaCaixa(atual, eng, vendaId, 148000)
    if (!v.ok) throw new Error(v.erro)
    expect(vendaAtiva(v.base, 'u1')!.valorCaixa).toBe(148000)
    const fim = etapa(v.base, 'recebido', '20/12/2026')
    if (!fim.ok) throw new Error(fim.erro)
    expect(situacaoDaVenda(vendaAtiva(fim.base, 'u1'))).toBe('concluida')
    expect(vendaAtiva(fim.base, 'u1')!.recebidoEm).toBe('2026-12-20')
    expect(desistirDaVenda(fim.base, eng, vendaId, 'x', relogio).ok).toBe(false)
    expect(etapa(fim.base, 'pendencia').ok).toBe(false)
  })

  it('pendência da Caixa se repete e não avança a etapa', () => {
    const { base, eng, vendaId } = reservada()
    const p1 = registrarEtapa(base, eng, vendaId, { chave: 'pendencia', data: '10/12/2026', observacao: 'Falta comprovante de renda' }, relogio)
    if (!p1.ok) throw new Error(p1.erro)
    expect(registrarEtapa(base, eng, vendaId, { chave: 'pendencia', data: '10/12/2026', observacao: '' }, relogio).ok).toBe(false)
    expect(proximaEtapa(vendaAtiva(p1.base, 'u1')!)).toBe('documentos')
  })

  it('comissão: percentual sobre o valor da Caixa mais o extra; só o administrador define', () => {
    const { base, eng, admin, vendaId } = reservada()
    const v = definirValorDaCaixa(base, eng, vendaId, 150000)
    if (!v.ok) throw new Error(v.erro)
    expect(comissaoDaVenda(vendaAtiva(v.base, 'u1')!)).toEqual({ porPercentual: 4500, extra: 0, total: 4500 })
    expect(definirComissaoDaVenda(v.base, eng, vendaId, { percentual: 4, extra: 0, motivoDoExtra: '' }).ok).toBe(false)
    expect(definirComissaoDaVenda(v.base, admin, vendaId, { percentual: 3, extra: 500, motivoDoExtra: '' }).ok).toBe(false)
    expect(definirComissaoDaVenda(v.base, admin, vendaId, { percentual: 3, extra: -5, motivoDoExtra: 'x' }).ok).toBe(false)
    const c = definirComissaoDaVenda(v.base, admin, vendaId, { percentual: 3, extra: 500, motivoDoExtra: 'Bônus' })
    if (!c.ok) throw new Error(c.erro)
    expect(comissaoDaVenda(vendaAtiva(c.base, 'u1')!)).toEqual({ porPercentual: 4500, extra: 500, total: 5000 })
  })

  it('desistência libera a unidade e guarda o histórico; só o administrador desfaz etapa', () => {
    const { base, eng, admin, vendaId } = reservada()
    const e = registrarEtapa(base, eng, vendaId, { chave: 'documentos', data: '10/12/2026', observacao: '' }, relogio)
    if (!e.ok) throw new Error(e.erro)
    expect(desfazerUltimaEtapa(e.base, eng, vendaId).ok).toBe(false)
    const d = desfazerUltimaEtapa(e.base, admin, vendaId)
    if (!d.ok) throw new Error(d.erro)
    expect(vendaAtiva(d.base, 'u1')!.etapas).toHaveLength(0)
    const r = desistirDaVenda(d.base, eng, vendaId, 'Sem crédito', relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(vendaAtiva(r.base, 'u1')).toBeUndefined()
    expect(r.base.vendasUnidade).toHaveLength(1)
    const nova = reservarUnidade(r.base, eng, 'u1', { corretorId: 'c1', interessado: 'João', observacao: '' }, relogio)
    expect(nova.ok).toBe(true)
  })

  it('lista as unidades com as duas situações e o resumo', () => {
    const { base, eng } = reservada()
    const comLaudo = salvarLaudo(base, eng, 'u2', laudo(), relogio)
    if (!comLaudo.ok) throw new Error(comLaudo.erro)
    const linhas = linhasDeVendas(comLaudo.base, 'o1', '2026-12-17')
    expect(linhas.map((l) => [l.unidade.numero, l.situacaoVenda, l.situacaoLaudo])).toEqual([['101', 'reservada', 'sem_laudo'], ['102', 'livre', 'valido']])
    expect(resumoDeVendas(linhas)).toEqual({ livre: 1, reservada: 1, em_andamento: 0, concluida: 0 })
  })
})

describe('custos da venda e conta da comissão', () => {
  function comCategorias() {
    const c = reservada()
    const r = incluirCategoriasDeVendas(c.base, c.admin, () => `cat-${++n}`)
    if (!r.ok) throw new Error(r.erro)
    return { ...c, base: r.base }
  }
  const custo = (categoriaId: string, valor = 1200) => ({ categoriaId, valor, vencimento: '20/12/2026', detalhe: 'guia', guia: [] as never[], comprovante: [] as never[], jaPago: false as boolean | null })

  it('sem as categorias de Vendas, avisa o administrador', () => {
    const { base, admin } = reservada()
    const r = lancarCustoDaVenda(base, admin, 'u1', custo('x'), relogio)
    expect(r.ok).toBe(false)
  })

  it('lança o custo como conta a pagar ligada à obra e ao apartamento', () => {
    const { base, admin } = comCategorias()
    const itbi = categoriasDeCustoDaVenda(base).find((c) => c.nome === 'ITBI da venda')!
    expect(categoriasDeCustoDaVenda(base).some((c) => c.nome === 'Comissão do corretor')).toBe(false)
    expect(lancarCustoDaVenda(base, admin, 'u1', { ...custo(itbi.id), vencimento: '' }, relogio).ok).toBe(false)
    const r = lancarCustoDaVenda(base, admin, 'u1', custo(itbi.id), relogio)
    if (!r.ok) throw new Error(r.erro)
    const [conta] = custosDaUnidade(r.base, 'u1')
    expect(conta).toMatchObject({ obraId: 'o1', unidadeId: 'u1', situacao: 'a_pagar', vencimento: '2026-12-20', valor: 1200 })
    expect(totalDeCustosDaUnidade(r.base, 'u1')).toBe(1200)
    expect(custosDaUnidade(r.base, 'u2')).toHaveLength(0)
    expect(lancarCustoDaVenda(base, 'enc', 'u1', custo(itbi.id), relogio).ok).toBe(false)
  })

  it('custo já pago: só o administrador, com data (guia e comprovante opcionais), e não cria conta a pagar', () => {
    const { base, admin, eng } = comCategorias()
    const itbi = categoriasDeCustoDaVenda(base).find((c) => c.nome === 'ITBI da venda')!
    const arquivo = (nome: string) => ({ nomeArquivo: nome, mime: 'image/png', tamanho: 1, uri: 'x', conteudoBase64: null })
    const pago = (extra = {}) => ({ ...custo(itbi.id), jaPago: true, dataPagamento: '18/12/2026', vencimento: '', comprovante: [arquivo('print.png')], ...extra })
    expect(lancarCustoDaVenda(base, eng, 'u1', pago(), relogio).ok).toBe(false)
    const semEscolha = lancarCustoDaVenda(base, admin, 'u1', pago({ jaPago: null }), relogio)
    expect(semEscolha.ok).toBe(false)
    if (!semEscolha.ok) expect(semEscolha.erros).toHaveProperty('situacao')
    expect(lancarCustoDaVenda(base, admin, 'u1', pago({ jaPago: undefined }), relogio).ok).toBe(false)
    expect(lancarCustoDaVenda(base, eng, 'u1', { ...custo(itbi.id), jaPago: null, guia: [arquivo('guia.pdf')] }, relogio).ok).toBe(false)
    const semComprovante = lancarCustoDaVenda(base, admin, 'u1', pago({ comprovante: [] }), relogio)
    expect(semComprovante.ok).toBe(true)
    expect(lancarCustoDaVenda(base, admin, 'u1', pago({ dataPagamento: '' }), relogio).ok).toBe(false)
    const r = lancarCustoDaVenda(base, admin, 'u1', pago({ guia: [arquivo('guia.pdf')] }), relogio)
    if (!r.ok) throw new Error(r.erro)
    const [conta] = custosDaUnidade(r.base, 'u1')
    expect(conta!.situacao).not.toBe('a_pagar')
    expect(conta).toMatchObject({ unidadeId: 'u1', data: '2026-12-18', valor: 1200 })
    expect(conta!.anexos.map((item) => item.tipoDoc)).toEqual(['guia', 'comprovante'])
  })

  it('a baixa de uma conta marca o comprovante e o documento da venda leva o tipo', () => {
    const { base, admin, vendaId } = comCategorias()
    const itbi = categoriasDeCustoDaVenda(base).find((c) => c.nome === 'ITBI da venda')!
    const r = lancarCustoDaVenda(base, admin, 'u1', custo(itbi.id), relogio)
    if (!r.ok) throw new Error(r.erro)
    const conta = custosDaUnidade(r.base, 'u1')[0]!
    const pagou = darBaixa(r.base, admin, conta.id, { data: '2026-12-19', valor: 1200, anexos: [{ nomeArquivo: 'c.png', mime: 'image/png', tamanho: 1, uri: 'x', conteudoBase64: null }] }, relogio)
    if (!pagou.ok) throw new Error(pagou.erro)
    expect(custosDaUnidade(pagou.base, 'u1')[0]!.anexos[0]!.tipoDoc).toBe('comprovante')
    expect(anexarNaVenda(r.base, admin, vendaId, [{ nomeArquivo: 'a.pdf', mime: 'application/pdf', tamanho: 1, uri: 'x', conteudoBase64: null }], relogio, 'Tipo inventado').ok).toBe(false)
    const doc = anexarNaVenda(r.base, admin, vendaId, [{ nomeArquivo: 'a.pdf', mime: 'application/pdf', tamanho: 1, uri: 'x', conteudoBase64: null }], relogio, 'Contrato da Caixa (assinado)')
    if (!doc.ok) throw new Error(doc.erro)
    expect(vendaAtiva(doc.base, 'u1')!.anexos[0]!.tipoDoc).toBe('Contrato da Caixa (assinado)')
    const mat = salvarMatricula(doc.base, admin, 'u1', { numero: '10', cartorio: 'Cartório', anexosNovos: [{ nomeArquivo: 'mat.pdf', mime: 'application/pdf', tamanho: 1, uri: 'x', conteudoBase64: null }] }, relogio)
    if (!mat.ok) throw new Error(mat.erro)
    const todos = documentosDeVendas(pagou.ok ? mat.base : mat.base, 'o1', 'u1')
    expect(todos.map((item) => item.grupo).sort()).toEqual(['Documento da venda', 'Matrícula'])
    const juntos = documentosDeVendas({ ...mat.base, despesas: pagou.base.despesas }, 'o1')
    expect(juntos.some((item) => item.grupo === 'Custo da venda' && item.tipo === 'Comprovante de pagamento' && item.alvo === 'despesa')).toBe(true)
    expect(documentosDeVendas(mat.base, 'o1', 'u2')).toHaveLength(0)
  })

  it('a comissão só vira conta com a venda concluída; antes só como adiantamento do administrador', () => {
    const { base, admin, eng, vendaId } = comCategorias()
    const v = definirValorDaCaixa(base, eng, vendaId, 150000)
    if (!v.ok) throw new Error(v.erro)
    expect(gerarContaDaComissao(v.base, eng, vendaId, { vencimento: '20/12/2026', adiantamento: true }, relogio).ok).toBe(false)
    expect(gerarContaDaComissao(v.base, admin, vendaId, { vencimento: '20/12/2026', adiantamento: false }, relogio).ok).toBe(false)
    const adiantada = gerarContaDaComissao(v.base, admin, vendaId, { vencimento: '20/12/2026', adiantamento: true }, relogio)
    if (!adiantada.ok) throw new Error(adiantada.erro)
    const conta = custosDaUnidade(adiantada.base, 'u1')[0]!
    expect(conta.valor).toBe(4500)
    expect(conta.observacao).toBe('Pagamento antes do depósito da Caixa')
    expect(vendaAtiva(adiantada.base, 'u1')!.comissaoAdiantada).toBe(true)
    expect(gerarContaDaComissao(adiantada.base, admin, vendaId, { vencimento: '20/12/2026', adiantamento: true }, relogio).ok).toBe(false)
  })

  it('depois do depósito da Caixa gera a conta sem marcar adiantamento', () => {
    const { base, admin, eng, vendaId } = comCategorias()
    let atual = base
    const passos = ['documentos', 'conformidade', 'conforme', 'minuta', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento'] as const
    for (const chave of passos) {
      const cliente = chave === 'minuta' ? { nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '' } : undefined
      const r = registrarEtapa(atual, eng, vendaId, { chave, data: '10/12/2026', observacao: '', cliente, valorCaixa: chave === 'minuta' ? 100000 : undefined }, relogio)
      if (!r.ok) throw new Error(r.erro)
      atual = r.base
    }
    const v = definirValorDaCaixa(atual, eng, vendaId, 100000)
    if (!v.ok) throw new Error(v.erro)
    const fim = registrarEtapa(comDocumentos(v.base), eng, vendaId, { chave: 'recebido', data: '20/12/2026', observacao: '' }, relogio)
    if (!fim.ok) throw new Error(fim.erro)
    const c = definirComissaoDaVenda(fim.base, admin, vendaId, { percentual: 3, extra: 500, motivoDoExtra: 'Bônus' })
    if (!c.ok) throw new Error(c.erro)
    const conta = gerarContaDaComissao(c.base, admin, vendaId, { vencimento: '22/12/2026', adiantamento: false }, relogio)
    if (!conta.ok) throw new Error(conta.erro)
    expect(custosDaUnidade(conta.base, 'u1')[0]).toMatchObject({ valor: 3500, observacao: '' })
    expect(vendaAtiva(conta.base, 'u1')!.comissaoAdiantada).toBeUndefined()
  })

  it('desfazer o recebimento pede o motivo e, com a comissão gerada, o que fazer com ela', () => {
    const { base, admin, eng, vendaId } = comCategorias()
    let atual = base
    const passos = ['documentos', 'conformidade', 'conforme', 'minuta', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento', 'recebido'] as const
    for (const chave of passos) {
      const cliente = chave === 'minuta' ? { nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '' } : undefined
      const r = registrarEtapa(comDocumentos(atual), eng, vendaId, { chave, data: '10/12/2026', observacao: '', cliente, valorCaixa: chave === 'minuta' ? 100000 : undefined }, relogio)
      if (!r.ok) throw new Error(r.erro)
      atual = r.base
    }
    const c = definirComissaoDaVenda(atual, admin, vendaId, { percentual: 3, extra: 500, motivoDoExtra: 'Bônus' })
    if (!c.ok) throw new Error(c.erro)
    const gerada = gerarContaDaComissao(c.base, admin, vendaId, { vencimento: '22/12/2026', adiantamento: false }, relogio)
    if (!gerada.ok) throw new Error(gerada.erro)
    // com a conta gerada, a comissão e o corretor não mudam mais
    expect(definirComissaoDaVenda(gerada.base, admin, vendaId, { percentual: 4, extra: 0, motivoDoExtra: '' }).ok).toBe(false)
    expect(definirCorretorDaVenda(gerada.base, admin, vendaId, 'c1').ok).toBe(false)
    // venda concluída sem conta: só o administrador muda o corretor
    expect(definirCorretorDaVenda(atual, eng, vendaId, 'c1').ok).toBe(false)
    expect(definirCorretorDaVenda(atual, admin, vendaId, 'c1').ok).toBe(true)
    // sem motivo e sem escolha: recusa
    expect(desfazerUltimaEtapa(gerada.base, admin, vendaId, {}, relogio).ok).toBe(false)
    expect(desfazerUltimaEtapa(gerada.base, admin, vendaId, { motivo: 'Marcado por engano' }, relogio).ok).toBe(false)
    // manter a conta como adiantamento
    const manter = desfazerUltimaEtapa(gerada.base, admin, vendaId, { motivo: 'Marcado por engano', comissao: 'adiantamento' }, relogio)
    if (!manter.ok) throw new Error(manter.erro)
    const vendaMantida = vendaAtiva(manter.base, 'u1')!
    expect(situacaoDaVenda(vendaMantida)).toBe('em_andamento')
    expect(vendaMantida.comissaoAdiantada).toBe(true)
    expect(vendaMantida.etapasDesfeitas?.[0]).toMatchObject({ chave: 'recebido', motivo: 'Marcado por engano', comissao: 'adiantamento' })
    expect(custosDaUnidade(manter.base, 'u1')[0]!.observacao).toContain('Pagamento antes do depósito da Caixa')
    // cancelar a conta
    const cancelar = desfazerUltimaEtapa(gerada.base, admin, vendaId, { motivo: 'Marcado por engano', comissao: 'cancelar' }, relogio)
    if (!cancelar.ok) throw new Error(cancelar.erro)
    expect(custosDaUnidade(cancelar.base, 'u1')).toHaveLength(0)
    expect(vendaAtiva(cancelar.base, 'u1')!.comissaoDespesaId).toBeUndefined()
    expect(vendaAtiva(cancelar.base, 'u1')!.etapasDesfeitas?.[0]!.comissao).toBe('cancelada')
  })
})

describe('valor de venda da unidade', () => {
  it('existe sem reserva, só quem cadastra unidades define, e a venda nasce sem valor da Caixa', () => {
    const { base, admin, eng } = cenario()
    expect(definirValorDaUnidade(base, eng, 'u1', 200000).ok).toBe(false)
    expect(definirValorDaUnidade(base, admin, 'u1', 0).ok).toBe(false)
    const r = definirValorDaUnidade(base, admin, 'u1', 200000)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.unidades.find((u) => u.id === 'u1')!.valorPedido).toBe(200000)
    const reserva = reservarUnidade(r.base, eng, 'u1', { corretorId: 'c1', interessado: 'Maria', observacao: '' }, relogio)
    if (!reserva.ok) throw new Error(reserva.erro)
    expect(vendaAtiva(reserva.base, 'u1')!.valorCaixa).toBeNull()
    const novo = definirValorDaUnidade(reserva.base, admin, 'u1', 210000)
    if (!novo.ok) throw new Error(novo.erro)
    expect(vendaAtiva(novo.base, 'u1')!.valorCaixa).toBeNull()
  })
})

describe('reserva opcional', () => {
  it('a venda começa sem reserva nenhuma, só com o corretor', () => {
    const { base, eng } = cenario()
    const r = iniciarVenda(base, eng, 'u1', { corretorId: null, interessado: '', observacao: '' }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const venda = vendaAtiva(r.base, 'u1')!
    expect(venda.reservada).toBe(false)
    expect(venda.corretorId).toBeNull()
    const comCorretor = definirCorretorDaVenda(r.base, eng, venda.id, 'c1')
    if (!comCorretor.ok) throw new Error(comCorretor.erro)
    expect(vendaAtiva(comCorretor.base, 'u1')).toMatchObject({ corretorId: 'c1', comissaoPercentual: 3 })
    expect(definirCorretorDaVenda(r.base, eng, venda.id, 'x').ok).toBe(false)
    expect(situacaoDaVenda(venda)).toBe('em_andamento')
    expect(iniciarVenda(r.base, eng, 'u1', { corretorId: 'c1', interessado: '', observacao: '' }, relogio).ok).toBe(false)
    const etapa = registrarEtapa(r.base, eng, venda.id, { chave: 'documentos', data: '10/12/2026', observacao: '' }, relogio)
    expect(etapa.ok).toBe(true)
  })
  it('a pré-reserva é só informação: depois dela a venda começa, ou a reserva cai', () => {
    const { base, eng, vendaId } = reservada()
    expect(situacaoDaVenda(vendaAtiva(base, 'u1'))).toBe('reservada')
    const r = iniciarVenda(base, eng, 'u1', { corretorId: 'c1', interessado: 'Maria', observacao: '' }, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.id).toBe(vendaId)
    expect(situacaoDaVenda(vendaAtiva(r.base, 'u1'))).toBe('em_andamento')
    const cancelada = desistirDaVenda(base, eng, vendaId, 'Reserva cancelada', relogio)
    if (!cancelada.ok) throw new Error(cancelada.erro)
    expect(situacaoDaVenda(vendaAtiva(cancelada.base, 'u1'))).toBe('livre')
  })
})

describe('valor extra do cliente', () => {
  const entrada = (extra: Partial<Parameters<typeof salvarExtraDoCliente>[3]> = {}) => ({
    valor: 10000, parcelas: [{ vencimento: '10/01/2027', valor: 5000 }, { vencimento: '10/02/2027', valor: 5000 }],
    credorId: 'e1', contaId: 'cta1', jurosMensalPercentual: 1, multaPercentual: 2, avalista: null, ...extra,
  })

  it('a diferença entre o preço e a Caixa é o que o cliente paga à parte', () => {
    expect(diferencaDaVenda(160000, 150000)).toBe(10000)
    expect(diferencaDaVenda(150000, 150000)).toBe(0)
    expect(diferencaDaVenda(null, 150000)).toBeNull()
    expect(diferencaDaVenda(160000, null)).toBeNull()
  })

  it('divide em parcelas mensais e a última leva os centavos', () => {
    expect(dividirEmParcelas(10000, 3, '2027-01-31')).toEqual([
      { vencimento: '2027-01-31', valor: 3333.33 }, { vencimento: '2027-02-28', valor: 3333.33 }, { vencimento: '2027-03-31', valor: 3333.34 },
    ])
    expect(dividirEmParcelas(0, 3, '2027-01-31')).toEqual([])
    expect(dividirEmParcelas(100, 0, '2027-01-31')).toEqual([])
  })

  it('exige que a soma das parcelas bata, valida avalista, juros e multa', () => {
    const { base, eng, admin, vendaId } = reservada()
    expect(salvarExtraDoCliente(base, eng, vendaId, entrada({ parcelas: [{ vencimento: '10/01/2027', valor: 4000 }] }), relogio).ok).toBe(false)
    expect(salvarExtraDoCliente(base, eng, vendaId, entrada({ parcelas: [{ vencimento: '31/02/2027', valor: 10000 }] }), relogio).ok).toBe(false)
    expect(salvarExtraDoCliente(base, admin, vendaId, entrada({ jurosMensalPercentual: 120 }), relogio).ok).toBe(false)
    expect(salvarExtraDoCliente(base, eng, vendaId, entrada({ avalista: { nome: 'Pedro', cpf: '111', telefone: '', endereco: '' } }), relogio).ok).toBe(false)
    expect(salvarExtraDoCliente(base, eng, vendaId, entrada({ credorId: 'x' }), relogio).ok).toBe(false)
    expect(salvarExtraDoCliente(base, eng, vendaId, entrada({ contaId: 'outra' }), relogio).ok).toBe(false)
    expect(salvarExtraDoCliente(base, eng, vendaId, entrada({ credorId: null, contaId: null }), relogio).ok).toBe(true)
    expect(salvarExtraDoCliente(base, 'enc', vendaId, entrada(), relogio).ok).toBe(false)
    const r = salvarExtraDoCliente(base, eng, vendaId, entrada({ avalista: { nome: 'Pedro', cpf: '390.533.447-05', telefone: '', endereco: 'Rua 1' } }), relogio)
    if (!r.ok) throw new Error(r.erro)
    const extra = vendaAtiva(r.base, 'u1')!.extraDoCliente!
    expect(extra.parcelas.map((p) => [p.numero, p.vencimento, p.valor])).toEqual([[1, '2027-01-10', 5000], [2, '2027-02-10', 5000]])
    expect(extra.avalista).toMatchObject({ nome: 'Pedro', cpf: '39053344705' })
    expect(extra).toMatchObject({ credorId: 'e1', contaId: 'cta1' })
    expect(extra.credor).toContain('SPE Tabata Ltda')
    expect(extra.contaDeDestino).toContain('Conta SPE')
  })

  it('só o administrador muda juros e multa; os outros ficam com o padrão ou com o que já estava', () => {
    const { base, eng, admin, vendaId } = reservada()
    const padrao = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 1, multaPercentual: 2 })
    if (!padrao.ok) throw new Error(padrao.erro)
    const comEng = salvarExtraDoCliente(padrao.base, eng, vendaId, entrada({ jurosMensalPercentual: 9, multaPercentual: 9 }), relogio)
    if (!comEng.ok) throw new Error(comEng.erro)
    expect(vendaAtiva(comEng.base, 'u1')!.extraDoCliente).toMatchObject({ jurosMensalPercentual: 1, multaPercentual: 2 })
    const comAdmin = salvarExtraDoCliente(comEng.base, admin, vendaId, entrada({ jurosMensalPercentual: 3, multaPercentual: 5 }), relogio)
    if (!comAdmin.ok) throw new Error(comAdmin.erro)
    expect(vendaAtiva(comAdmin.base, 'u1')!.extraDoCliente).toMatchObject({ jurosMensalPercentual: 3, multaPercentual: 5 })
    const eng2 = salvarExtraDoCliente(comAdmin.base, eng, vendaId, entrada({ jurosMensalPercentual: 0, multaPercentual: 0 }), relogio)
    if (!eng2.ok) throw new Error(eng2.erro)
    expect(vendaAtiva(eng2.base, 'u1')!.extraDoCliente).toMatchObject({ jurosMensalPercentual: 3, multaPercentual: 5 })
  })

  it('o administrador recebe as parcelas; refazer o extra preserva as já recebidas; remover só sem recebimento', () => {
    const { base, eng, admin, vendaId } = reservada()
    const r = salvarExtraDoCliente(base, eng, vendaId, entrada(), relogio)
    if (!r.ok) throw new Error(r.erro)
    const [p1] = vendaAtiva(r.base, 'u1')!.extraDoCliente!.parcelas
    expect(receberParcelaDoExtra(r.base, eng, vendaId, p1!.id, '10/01/2027').ok).toBe(false)
    expect(receberParcelaDoExtra(r.base, admin, vendaId, p1!.id, '').ok).toBe(false)
    const rec = receberParcelaDoExtra(r.base, admin, vendaId, p1!.id, '10/01/2027')
    if (!rec.ok) throw new Error(rec.erro)
    expect(totalRecebidoDoExtra(vendaAtiva(rec.base, 'u1')!.extraDoCliente)).toBe(5000)
    expect(parcelasDoExtraEmAtraso(vendaAtiva(rec.base, 'u1')!.extraDoCliente, '2027-03-01')).toHaveLength(1)
    expect(removerExtraDoCliente(rec.base, eng, vendaId).ok).toBe(false)
    const refeito = salvarExtraDoCliente(rec.base, eng, vendaId, entrada(), relogio)
    if (!refeito.ok) throw new Error(refeito.erro)
    expect(vendaAtiva(refeito.base, 'u1')!.extraDoCliente!.parcelas[0]!.recebidaEm).toBe('2027-01-10')
    const desfeito = receberParcelaDoExtra(rec.base, admin, vendaId, p1!.id, null)
    if (!desfeito.ok) throw new Error(desfeito.erro)
    expect(removerExtraDoCliente(desfeito.base, eng, vendaId).ok).toBe(true)
  })

  it('só o administrador registra a matrícula do imóvel', () => {
    const { base, eng, admin } = reservada()
    const arquivo = { nomeArquivo: 'm.pdf', tipoMime: 'application/pdf', tamanho: 10, uri: 'x' } as never
    expect(salvarMatricula(base, eng, 'u1', { numero: '221.512', cartorio: 'Cartório X', anexosNovos: [] }, relogio).ok).toBe(false)
    expect(salvarMatricula(base, admin, 'u1', { numero: '', cartorio: 'Cartório X', anexosNovos: [] }, relogio).ok).toBe(false)
    expect(salvarMatricula(base, admin, 'u1', { numero: '221.512', cartorio: '', anexosNovos: [] }, relogio).ok).toBe(false)
    const r = salvarMatricula(base, admin, 'u1', { numero: '221.512', cartorio: 'Cartório X', anexosNovos: [arquivo] }, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.matriculasUnidade[0]).toMatchObject({ unidadeId: 'u1', numero: '221.512', cartorio: 'Cartório X' })
    const de_novo = salvarMatricula(r.base, admin, 'u1', { numero: '300', cartorio: 'Cartório Y', anexosNovos: [] }, relogio)
    if (!de_novo.ok) throw new Error(de_novo.erro)
    expect(de_novo.base.matriculasUnidade).toHaveLength(1)
    expect(de_novo.base.matriculasUnidade[0]!.anexos).toHaveLength(1)
    expect(de_novo.base.matriculasUnidade[0]!.anexos[0]!.nomeArquivo).toBe('m.pdf')
    expect(salvarMatricula(r.base, admin, 'u1', { numero: '300', cartorio: 'Cartório Y', anexosNovos: [arquivo, arquivo] }, relogio).ok).toBe(false)
    const trocado = salvarMatricula(r.base, admin, 'u1', { numero: '300', cartorio: 'Cartório Y', anexosNovos: [{ nomeArquivo: 'outro.pdf', tipoMime: 'application/pdf', tamanho: 5, uri: 'y' } as never] }, relogio)
    if (!trocado.ok) throw new Error(trocado.erro)
    expect(trocado.base.matriculasUnidade[0]!.anexos).toHaveLength(1)
    expect(trocado.base.matriculasUnidade[0]!.anexos[0]!.nomeArquivo).toBe('outro.pdf')
  })

  it('a empresa liga e desliga etapas; contrato assinado e dinheiro recebido ficam sempre', () => {
    const { base, eng, admin, vendaId } = reservada()
    expect(etapasAtivas(base)).toHaveLength(10)
    expect(salvarConfiguracaoDeVendas(base, eng, { jurosMensalPercentual: null, multaPercentual: null, etapasDesligadas: ['itbi'] }).ok).toBe(false)
    const simples = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: null, multaPercentual: null, etapasDesligadas: ['documentos', 'conformidade', 'conforme', 'minuta', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento', 'recebido'] })
    if (!simples.ok) throw new Error(simples.erro)
    expect(etapasAtivas(simples.base)).toEqual(['minuta', 'recebido'])
    // a próxima etapa pula as desligadas e o app não aceita uma desligada
    expect(proximaEtapa(vendaAtiva(simples.base, 'u1')!, etapasAtivas(simples.base))).toBe('minuta')
    const pulou = registrarEtapa(simples.base, eng, vendaId, { chave: 'documentos', data: '10/12/2026', observacao: '' }, relogio)
    expect(pulou.ok).toBe(false)
    const maria = { nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '' }
    const m = registrarEtapa(simples.base, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente: maria, valorCaixa: 150000 }, relogio)
    if (!m.ok) throw new Error(m.erro)
    expect(textoDaEtapaAtual(vendaAtiva(m.base, 'u1'), etapasAtivas(m.base))).toBe('Etapa 1 de 2: Contrato assinado')
    expect(proximaEtapa(vendaAtiva(m.base, 'u1')!, etapasAtivas(m.base))).toBe('recebido')
    const r = registrarEtapa(comDocumentos(m.base), eng, vendaId, { chave: 'recebido', data: '11/12/2026', observacao: '' }, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(situacaoDaVenda(vendaAtiva(r.base, 'u1'))).toBe('concluida')
    // salvar só juros e multa não perde as etapas escolhidas
    const juros = salvarConfiguracaoDeVendas(simples.base, admin, { jurosMensalPercentual: 1, multaPercentual: 2 })
    if (!juros.ok) throw new Error(juros.erro)
    expect(etapasAtivas(juros.base)).toEqual(['minuta', 'recebido'])
    // ligar uma etapa de volta não manda a venda para trás
    const completo = salvarConfiguracaoDeVendas(m.base, admin, { jurosMensalPercentual: null, multaPercentual: null, etapasDesligadas: [] })
    if (!completo.ok) throw new Error(completo.erro)
    expect(proximaEtapa(vendaAtiva(completo.base, 'u1')!, etapasAtivas(completo.base))).toBe('itbi')
  })

  it('contas a receber: o valor da Caixa e as parcelas do extra, com a conta que recebeu', () => {
    const { base, eng, admin, vendaId } = reservada()
    const empresa = { id: 'e1', tipo: 'spe', razaoSocial: 'SPE Tabata Ltda', cnpj: '11222333000181', contas: [{ id: 'cta1', tipo: 'corrente', apelido: 'Conta SPE', banco: 'Caixa', agencia: '1', conta: '2' }] } as unknown as BaseDados['empresas'][number]
    const simples = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: null, multaPercentual: null, etapasDesligadas: ['documentos', 'conformidade', 'conforme', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento'] })
    if (!simples.ok) throw new Error(simples.erro)
    const comEmpresa: BaseDados = { ...simples.base, empresas: [empresa], obras: base.obras.map((obra) => ({ ...obra, empresaDeVendasId: 'e1' })) }
    // só reservada: nada a receber
    expect(contasAReceber(comEmpresa, '2026-12-20')).toEqual([])
    const maria = { nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '' }
    const m = registrarEtapa(comEmpresa, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente: maria, valorCaixa: 150000 }, relogio)
    if (!m.ok) throw new Error(m.erro)
    const aberta = contasAReceber(m.base, '2026-12-20')
    expect(aberta).toHaveLength(1)
    expect(aberta[0]).toMatchObject({ tipo: 'caixa', valor: 150000, situacao: 'a_receber', vencimento: null })
    // conta de outra empresa não vale
    const ruim = registrarEtapa(comDocumentos(m.base), eng, vendaId, { chave: 'recebido', data: '11/12/2026', observacao: '', contaId: 'qualquer' }, relogio)
    expect(ruim.ok).toBe(false)
    const semConta = registrarEtapa(comDocumentos(m.base), eng, vendaId, { chave: 'recebido', data: '11/12/2026', observacao: '' }, relogio)
    if (!semConta.ok) throw new Error(semConta.erro)
    expect(contasAReceber(semConta.base, '2026-12-20')[0]).toMatchObject({ situacao: 'recebida', recebidoEm: '2026-12-11', conta: '' })
    expect(completarRecebimentoDaCaixa(semConta.base, eng, vendaId, 'cta1', [], relogio).ok).toBe(false)
    const completa = completarRecebimentoDaCaixa(semConta.base, admin, vendaId, 'cta1', [{ uri: 'file:///c.pdf', nomeArquivo: 'c.pdf', tipoMime: 'application/pdf', tamanho: 10 } as never], relogio)
    if (!completa.ok) throw new Error(completa.erro)
    expect(contasAReceber(completa.base, '2026-12-20')[0]!.conta).toContain('Conta SPE')
    expect(vendaAtiva(completa.base, 'u1')!.anexos[0]).toMatchObject({ tipoDoc: 'Comprovante de recebimento' })
    // desfazer o recebimento limpa a conta
    const desfeita = desfazerUltimaEtapa(completa.base, admin, vendaId, { motivo: 'Marcada por engano' }, relogio)
    if (!desfeita.ok) throw new Error(desfeita.erro)
    expect(contasAReceber(desfeita.base, '2026-12-20')[0]).toMatchObject({ situacao: 'a_receber', conta: '' })
  })

})

describe('contrato de confissão de dívida', () => {
  it('escreve o valor por extenso', () => {
    expect(inteiroPorExtenso(0)).toBe('zero')
    expect(inteiroPorExtenso(100)).toBe('cem')
    expect(inteiroPorExtenso(101)).toBe('cento e um')
    expect(inteiroPorExtenso(1000)).toBe('mil')
    expect(inteiroPorExtenso(2021)).toBe('dois mil e vinte e um')
    expect(inteiroPorExtenso(14400)).toBe('quatorze mil e quatrocentos')
    expect(inteiroPorExtenso(1250000)).toBe('um milhão, duzentos e cinquenta mil')
    expect(valorPorExtenso(14400)).toContain('(quatorze mil e quatrocentos reais)')
    expect(valorPorExtenso(1)).toContain('(um real)')
    expect(valorPorExtenso(2000000)).toContain('(dois milhões de reais)')
    expect(valorPorExtenso(10.5)).toContain('(dez reais e cinquenta centavos)')
    expect(valorPorExtenso(0.01)).toContain('(um centavo)')
  })

  function pronta(dois: boolean) {
    const { base, eng, admin, vendaId } = reservada()
    const simples = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 3, multaPercentual: 10, etapasDesligadas: ['documentos', 'conformidade', 'conforme', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento'], honorariosPercentual: 20, comarcaPadrao: 'Luziânia-GO' })
    if (!simples.ok) throw new Error(simples.erro)
    const maria = { nome: 'Maria Silva', cpf: '390.533.447-05', telefone: '(62) 99999-0000', email: '', nacionalidade: 'brasileira', estadoCivil: 'casado(a)', profissao: 'do lar', identidade: '1.521.945 SSP/DF', endereco: 'casa 01, quadra C-8, lote 36, Luziânia-GO' }
    const joao = { ...maria, nome: 'João Silva', cpf: '529.982.247-25', profissao: 'marceneiro', identidade: '1.320.662 SSP/DF' }
    const m = registrarEtapa(simples.base, eng, vendaId, { chave: 'minuta', data: '10/12/2026', observacao: '', cliente: maria, ...(dois ? { segundoComprador: joao } : {}), valorCaixa: 150000 }, relogio)
    if (!m.ok) throw new Error(m.erro)
    const e = salvarExtraDoCliente(m.base, admin, vendaId, { valor: 14400, parcelas: [{ vencimento: '05/07/2027', valor: 7200 }, { vencimento: '05/08/2027', valor: 7200 }], credorId: 'e1', contaId: 'cta1', jurosMensalPercentual: 3, multaPercentual: 10, avalista: null }, relogio)
    if (!e.ok) throw new Error(e.erro)
    return { base: e.base, admin, vendaId }
  }

  it('lista o que falta e não gera o contrato pela metade', () => {
    const { base, vendaId } = pronta(false)
    const r = montarContrato(base, vendaId, '2026-12-20')
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.faltas.some((f) => f.includes('Matrícula'))).toBe(true)
      expect(r.faltas.some((f) => f.includes('sede'))).toBe(true)
    }
  })

  it('preenche o modelo com um comprador, e com dois inclui a solidariedade', () => {
    for (const dois of [false, true]) {
      const { base, admin, vendaId } = pronta(dois)
      const mat = salvarMatricula(base, admin, 'u1', { numero: '221.512', cartorio: 'Cartório de Registro de Imóveis da 1ª Circunscrição de Luziânia-GO', anexosNovos: [{ nomeArquivo: 'mat.pdf', mime: 'application/pdf', tamanho: 1, uri: 'x', conteudoBase64: null }] }, relogio)
      if (!mat.ok) throw new Error(mat.erro)
      const comSede: BaseDados = { ...mat.base, empresas: mat.base.empresas.map((item) => ({ ...item, logradouro: 'Rua 10', cidade: 'Luziânia', uf: 'GO' })), obras: mat.base.obras.map((obra) => ({ ...obra, empresaDeVendasId: 'e1', endereco: 'Rua das Flores', cidade: 'Luziânia', uf: 'GO' })) }
      const r = montarContrato(comSede, vendaId, '2026-12-20')
      if (!r.ok) throw new Error(r.faltas.join(' | '))
      const texto = r.contrato.blocos.map((b) => ('texto' in b ? b.texto : '')).join('\n')
      expect(texto).toContain('MARIA SILVA, brasileira, casado(a), do lar')
      expect(texto).toContain('quatorze mil e quatrocentos reais')
      expect(texto).toContain('matrícula nº 221.512')
      expect(texto).toContain('multa moratória de 10%')
      expect(texto).toContain('juros de 3% ao mês')
      expect(texto).toContain('na base de 20%')
      expect(texto).toContain('foro da comarca de Luziânia-GO')
      expect(texto).toContain('Luziânia-GO, 20 de dezembro de 2026.')
      expect(texto).not.toContain('{{')
      expect(texto.includes('solidária')).toBe(dois)
      expect(texto.includes('JOÃO SILVA')).toBe(dois)
      expect(texto.includes('DEVEDORES')).toBe(dois)
      const tabela = r.contrato.blocos.find((b) => b.tipo === 'tabela')
      expect(tabela && 'linhas' in tabela ? tabela.linhas : []).toHaveLength(2)
      const html = contratoEmHtml(r.contrato)
      expect(html).toContain('<table class="parcelas">')
      expect(html).toContain('TESTEMUNHA')
    }
  })

  it('aceita um modelo editado e recusa marcador desconhecido', () => {
    const { base, admin } = pronta(false)
    const ruim = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 3, multaPercentual: 10, modeloDoContrato: 'Olá {{DEVEDORX}}' })
    expect(ruim.ok).toBe(false)
    const bom = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 3, multaPercentual: 10, modeloDoContrato: 'Contrato de {{CREDOR}}' })
    expect(bom.ok).toBe(true)
    // salvar sem o modelo mantém o editado; vazio volta ao padrão
    if (!bom.ok) return
    const manteve = salvarConfiguracaoDeVendas(bom.base, admin, { jurosMensalPercentual: 3, multaPercentual: 10 })
    if (!manteve.ok) throw new Error(manteve.erro)
    expect(manteve.base.configuracoesVendas[0]!.modeloDoContrato).toBe('Contrato de {{CREDOR}}')
    const padrao = salvarConfiguracaoDeVendas(manteve.base, admin, { jurosMensalPercentual: 3, multaPercentual: 10, modeloDoContrato: '' })
    if (!padrao.ok) throw new Error(padrao.erro)
    expect(padrao.base.configuracoesVendas[0]!.modeloDoContrato).toBeUndefined()
    expect(MODELO_PADRAO_DO_CONTRATO).toContain('{{VALOR_TOTAL}}')
  })
  it('notas promissórias: uma por parcela escolhida, quatro por folha', () => {
    const { base, admin, vendaId } = pronta(true)
    const venda = base.vendasUnidade.find((item) => item.id === vendaId)!
    const ids = venda.extraDoCliente!.parcelas.map((p) => p.id)
    expect(montarPromissorias(base, vendaId, [], '2026-12-20').ok).toBe(false)
    const comEmpresa: BaseDados = { ...base, obras: base.obras.map((obra) => ({ ...obra, empresaDeVendasId: 'e1', cidade: 'Luziânia', uf: 'GO' })) }
    const so1 = montarPromissorias(comEmpresa, vendaId, [ids[0]!, ids[1]!], '2026-12-20')
    if (!so1.ok) throw new Error(so1.faltas.join(' | '))
    expect(so1.notas).toHaveLength(2)
    // o vencimento é de cada parcela; a data de baixo é a da assinatura, igual nas duas
    expect(so1.notas[0]!.paragrafos.join(' ')).toContain('Vencimento: 05/07/2027')
    expect(so1.notas[0]!.paragrafos.join(' ')).toContain('Luziânia-GO, 20 de dezembro de 2026.')
    expect(so1.notas[1]!.paragrafos.join(' ')).toContain('Luziânia-GO, 20 de dezembro de 2026.')
    expect(montarPromissorias(comEmpresa, vendaId, [ids[0]!], '').ok).toBe(false)
    const semCidade = montarPromissorias({ ...comEmpresa, obras: comEmpresa.obras.map((o) => ({ ...o, cidade: '' })) }, vendaId, ids, '2026-12-20')
    expect(semCidade.ok).toBe(false)
    if (!semCidade.ok) expect(semCidade.faltas.some((f) => f.includes('Cidade da obra'))).toBe(true)
    expect(so1.notas[1]!.titulo).toBe('NOTA PROMISSÓRIA Nº 2/2')
    const texto = so1.notas[1]!.paragrafos.join('\n').replace(/\u00a0/g, ' ')
    expect(texto).toContain('Vencimento: 05/08/2027')
    expect(texto).toContain('R$ 7.200,00')
    expect(texto).toContain('sete mil e duzentos reais')
    expect(texto).toContain('SPE TABATA LTDA')
    expect(texto).toContain('MARIA SILVA, CPF nº 390.533.447-05')
    expect(texto).toContain('JOÃO SILVA')
    expect(so1.notas[1]!.assinantes).toEqual(['MARIA SILVA', 'JOÃO SILVA'])
    expect(texto).not.toContain('{{')
    // 5 notas = 2 folhas (4 + 1)
    const muitas = Array.from({ length: 5 }, () => so1.notas[0]!)
    expect((promissoriasEmHtml(muitas).match(/class="folha"/g) ?? []).length).toBe(2)
    expect(promissoriasEmHtml(muitas)).toContain('dashed')
    // modelo editável, com marcador errado recusado
    expect(salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 3, multaPercentual: 10, modeloDaPromissoria: 'Nota {{NADA}}' }).ok).toBe(false)
    const editado = salvarConfiguracaoDeVendas(comEmpresa, admin, { jurosMensalPercentual: 3, multaPercentual: 10, modeloDaPromissoria: 'Pague {{VALOR_NUMERICO}} em {{VENCIMENTO}}' })
    if (!editado.ok) throw new Error(editado.erro)
    const nota = montarPromissorias(editado.base, vendaId, [ids[0]!], '2026-12-20')
    if (!nota.ok) throw new Error(nota.faltas.join(' | '))
    expect(nota.notas[0]!.paragrafos.map((p) => p.replace(/\u00a0/g, ' '))).toEqual(['Pague R$ 7.200,00 em 05/07/2027'])
    expect(MODELO_PADRAO_DA_PROMISSORIA).toContain('{{VALOR}}')
  })

  it('carnê do cliente: parcelas, como pagar e o que acontece no atraso', () => {
    const { base, admin, vendaId } = pronta(true)
    const sem = montarCarne(base, vendaId)
    if (!sem.ok) throw new Error(sem.faltas.join(' | '))
    expect(sem.avisos).toHaveLength(0)
    expect(sem.carne.pagamento).toContain('Favorecido: SPE Tabata Ltda')
    expect(sem.carne.pagamento).not.toContain('PIX')
    const comConta: BaseDados = { ...base, empresas: base.empresas.map((e) => ({ ...e, contas: e.contas.map((c) => ({ ...c, pix: 'financeiro@tabata.com.br', tipoConta: 'CORRENTE' as const })) })) }
    const venda = comConta.vendasUnidade.find((v) => v.id === vendaId)!
    const recebida = receberParcelaDoExtra(comConta, admin, vendaId, venda.extraDoCliente!.parcelas[0]!.id, '10/07/2027')
    if (!recebida.ok) throw new Error(recebida.erro)
    const r = montarCarne(recebida.base, vendaId)
    if (!r.ok) throw new Error(r.faltas.join(' | '))
    expect(r.avisos).toHaveLength(0)
    const texto = JSON.stringify(r.carne).replace(/\u00a0/g, ' ')
    expect(r.carne.pagamento).toContain('PIX (chave): financeiro@tabata.com.br')
    expect(r.carne.pagamento).toContain('Favorecido: SPE Tabata Ltda')
    expect(r.carne.pagamento).toContain('agência 1234, conta corrente 5678-9')
    expect(r.carne.atraso).toContain('multa de 10% e juros de 3% ao mês')
    expect(r.carne.linhas.map((l) => l.situacao)).toEqual(['Paga em 10/07/2027', 'A pagar'])
    expect(texto).toContain('R$ 7.200,00')
    expect(r.carne.devedores).toHaveLength(2)
    const html = carneEmHtml(r.carne)
    expect(html).toContain('CRONOGRAMA DE PAGAMENTO')
    expect(html).toContain('Falta pagar')
    // marcador de pagamento no contrato só exige a conta se o modelo usar
    const modelo = salvarConfiguracaoDeVendas(comConta, admin, { jurosMensalPercentual: 3, multaPercentual: 10, modeloDoContrato: 'Pague em: {{DADOS_PARA_PAGAMENTO}}' })
    if (!modelo.ok) throw new Error(modelo.erro)
    const contrato = montarContrato(modelo.base, vendaId, '2026-12-20')
    expect(contrato.ok).toBe(false)
    if (!contrato.ok) expect(contrato.faltas.some((f) => f.includes('Conta de recebimento'))).toBe(false)
  })

  it('troca só o credor e a conta do valor extra, sem mexer nas parcelas', () => {
    const { base, admin, vendaId } = pronta(true)
    const venda = base.vendasUnidade.find((v) => v.id === vendaId)!
    const empresa = base.empresas[0]!
    const r = definirCredorDoExtra(base, admin, vendaId, { credorId: empresa.id, contaId: empresa.contas[0]?.id ?? null }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const novo = r.base.vendasUnidade.find((v) => v.id === vendaId)!.extraDoCliente!
    expect(novo.credorId).toBe(empresa.id)
    expect(novo.parcelas).toEqual(venda.extraDoCliente!.parcelas)
    expect(novo.valor).toBe(venda.extraDoCliente!.valor)
    expect(definirCredorDoExtra(base, admin, vendaId, { credorId: 'x', contaId: null }, relogio).ok).toBe(false)
    expect(definirCredorDoExtra(base, admin, vendaId, { credorId: empresa.id, contaId: 'y' }, relogio).ok).toBe(false)
  })

  it('baixa de parcela sem pagamento: motivo obrigatório, sai das contas a receber e do falta pagar', () => {
    const { base, admin, vendaId } = pronta(true)
    const venda = base.vendasUnidade.find((v) => v.id === vendaId)!
    const [p1, p2] = venda.extraDoCliente!.parcelas
    expect(baixarParcelaDoExtra(base, admin, vendaId, p1!.id, { data: '10/03/2027', motivo: '  ' }).ok).toBe(false)
    expect(baixarParcelaDoExtra(base, admin, vendaId, p1!.id, { data: 'x', motivo: 'sem condições' }).ok).toBe(false)
    const r = baixarParcelaDoExtra(base, admin, vendaId, p1!.id, { data: '10/03/2027', motivo: 'Cliente sem condições de pagar' })
    if (!r.ok) throw new Error(r.erro)
    const extra = r.base.vendasUnidade.find((v) => v.id === vendaId)!.extraDoCliente!
    expect(extra.parcelas[0]!.baixa).toMatchObject({ em: '2027-03-10', motivo: 'Cliente sem condições de pagar' })
    expect(totalBaixadoDoExtra(extra)).toBe(p1!.valor)
    expect(parcelasDoExtraEmAtraso(extra, '2030-01-01').map((p) => p.id)).toEqual([p2!.id])
    expect(contasAReceber(r.base, '2030-01-01').filter((c) => c.tipo === 'parcela')).toHaveLength(1)
    // não recebe parcela baixada, nem baixa parcela recebida
    expect(receberParcelaDoExtra(r.base, admin, vendaId, p1!.id, '10/04/2027').ok).toBe(false)
    const rec = receberParcelaDoExtra(base, admin, vendaId, p2!.id, '10/04/2027')
    if (!rec.ok) throw new Error(rec.erro)
    expect(baixarParcelaDoExtra(rec.base, admin, vendaId, p2!.id, { data: '10/05/2027', motivo: 'x' }).ok).toBe(false)
    // carnê
    const carne = montarCarne(r.base, vendaId)
    if (!carne.ok) throw new Error(carne.faltas.join(' | '))
    expect(carne.carne.linhas[0]!.situacao).toBe('Baixada')
    expect(carne.carne.aPagar.replace(/\u00a0/g, ' ')).toBe('R$ 7.200,00')
    // edição das parcelas mantém a baixa; desfazer limpa
    const desfeita = baixarParcelaDoExtra(r.base, admin, vendaId, p1!.id, null)
    if (!desfeita.ok) throw new Error(desfeita.erro)
    expect(desfeita.base.vendasUnidade.find((v) => v.id === vendaId)!.extraDoCliente!.parcelas[0]!.baixa).toBeUndefined()
    // a baixa não impede remover o valor extra
    expect(removerExtraDoCliente(r.base, admin, vendaId).ok).toBe(true)
  })

  it('fluxo: a receber, a pagar e previstos, com filtros de data e obra', () => {
    const { base, admin, vendaId } = pronta(false)
    const venda = base.vendasUnidade.find((v) => v.id === vendaId)!
    const [p1, p2] = venda.extraDoCliente!.parcelas
    const itens = fluxoFinanceiro(base, '2027-07-20')
    const caixa = itens.find((i) => i.id.endsWith('-caixa'))!
    expect(caixa).toMatchObject({ lado: 'receber', situacao: 'previsto', data: null, valor: 150000 })
    const comissao = itens.find((i) => i.id === `c-${vendaId}`)!
    expect(comissao).toMatchObject({ lado: 'pagar', situacao: 'previsto', data: null, valor: 4500 })
    expect(itens.find((i) => i.id.endsWith(p1!.id))!.situacao).toBe('atrasada')
    expect(itens.find((i) => i.id.endsWith(p2!.id))!.situacao).toBe('a_vencer')
    let t = totaisDoFluxo(itens)
    expect(t.receber).toMatchObject({ aReceber: 14400, atrasado: 7200, quitado: 0, previsto: 150000 })
    expect(t.pagar.previsto).toBe(4500)
    expect(t.saldoConfirmado).toBe(14400)
    expect(t.saldoComPrevisto).toBe(14400 + 150000 - 4500)
    // o previsto não sai pelo filtro de datas
    const julho = filtrarFluxo(itens, { obraId: '', de: '2027-07-01', ate: '2027-07-31' })
    expect(julho.map((i) => i.situacao).sort()).toEqual(['atrasada', 'previsto', 'previsto'])
    expect(filtrarFluxo(itens, { obraId: 'outra', de: '', ate: '' })).toHaveLength(0)
    // por mês: só o que tem data; por obra: tudo junto
    expect(agruparPorMes(itens).map((g) => g.titulo)).toEqual(['Julho/2027', 'Agosto/2027'])
    expect(agruparPorObra(itens)).toHaveLength(1)
    // baixa sem pagamento sai do fluxo; recebimento vira quitado
    const baixa = baixarParcelaDoExtra(base, admin, vendaId, p1!.id, { data: '20/07/2027', motivo: 'sem condições' })
    if (!baixa.ok) throw new Error(baixa.erro)
    expect(fluxoFinanceiro(baixa.base, '2027-07-20').some((i) => i.id.endsWith(p1!.id))).toBe(false)
    const rec = receberParcelaDoExtra(base, admin, vendaId, p1!.id, '10/07/2027')
    if (!rec.ok) throw new Error(rec.erro)
    t = totaisDoFluxo(fluxoFinanceiro(rec.base, '2027-07-20'))
    expect(t.receber).toMatchObject({ aReceber: 7200, atrasado: 0, quitado: 7200 })
    // atalhos de período
    expect(periodoDoAtalho('mes', '2027-02-10')).toEqual({ de: '2027-02-01', ate: '2027-02-28' })
    expect(periodoDoAtalho('30dias', '2027-01-20')).toEqual({ de: '2027-01-20', ate: '2027-02-19' })
    expect(periodoDoAtalho('ano', '2027-05-05')).toEqual({ de: '2027-01-01', ate: '2027-12-31' })
    expect(periodoDoAtalho('tudo', '2027-05-05')).toEqual({ de: '', ate: '' })
  })

  it('resultado da obra: só com a obra concluída, rateio por área, imposto só sobre a Caixa', () => {
    const { base: pronta1, admin, vendaId } = pronta(false)
    const comCat = incluirCategoriasDeVendas(pronta1, admin, () => `cat-${++n}`)
    if (!comCat.ok) throw new Error(comCat.erro)
    const catDe = (nome: string) => comCat.base.categoriasDespesa.find((c) => c.nome === nome)!.id
    const despesa = (id: string, categoriaId: string, valor: number, unidadeId?: string) => ({
      id, obraId: 'o1', categoriaId, descricao: id, valor, data: '2026-11-10', recebedor: '', etapaId: null, observacao: '', anexos: [], criadoEm: '2026-11-10T10:00:00Z', criadoPorId: admin, criadoPorNome: 'A',
      ...(unidadeId ? { unidadeId } : {}),
    })
    // Uma categoria de construção, fora dos grupos Terreno e Vendas.
    const outra = 'cat-cimento'
    const grupoDeMaterial = { ...comCat.base.gruposDespesa[0]!, id: 'g-material', nome: 'Material' }
    const categoriaDeMaterial = { ...comCat.base.categoriasDespesa[0]!, id: outra, grupoId: 'g-material', nome: 'Cimento' }
    const base: BaseDados = { ...comCat.base, gruposDespesa: [...comCat.base.gruposDespesa, grupoDeMaterial], categoriasDespesa: [...comCat.base.categoriasDespesa, categoriaDeMaterial], despesas: [...comCat.base.despesas, despesa('d1', outra, 10000), despesa('d2', catDe('Valor do terreno'), 20000), despesa('d3', catDe('ITBI da venda'), 1200, 'u1')] }
    // obra em execução: sem resultado
    const antes = resultadoDaObra(base, 'o1', true)
    expect(antes.pronto).toBe(false)
    const assinada: BaseDados = { ...base, obras: base.obras.map((o) => ({ ...o, status: 'OBRA CONCLUÍDA' as const })) }
    // contrato assinado e a Caixa ainda não pagou: a venda fica fora do resultado, à parte
    const espera = resultadoDaObra(assinada, 'o1', true)
    if (!espera.pronto) throw new Error('x')
    expect(espera.unidades.find((u) => u.unidadeId === 'u1')).toMatchObject({ situacao: 'aguardando', receitaCaixa: 0, imposto: 0, custosDaVenda: 0, resultado: -15000, aConfirmar: 149700 })
    expect(espera.totais).toMatchObject({ parcial: true, unidadesVendidas: 0, unidadesAguardando: 1, resultado: -30000, resultadoQuandoPagar: 119700 })
    expect(resultadoEmHtml(assinada, 'o1', '2027-01-10')).toContain('Aguardando o pagamento da Caixa (1)')
    // a Caixa pagou a unidade 101
    const concluida: BaseDados = { ...assinada, vendasUnidade: assinada.vendasUnidade.map((v) => (v.unidadeId === 'u1' ? { ...v, recebidoEm: '2026-12-01' } : v)) }
    const r = resultadoDaObra(concluida, 'o1', true)
    if (!r.pronto) throw new Error(r.motivos.join(' | '))
    const u1 = r.unidades.find((u) => u.unidadeId === 'u1')!
    const u2 = r.unidades.find((u) => u.unidadeId === 'u2')!
    expect(u1).toMatchObject({ receitaCaixa: 150000, receitaExtra: 14400, imposto: 9000, custoDaObra: 5000, terreno: 10000, custosDaVenda: 5700, resultado: 134700, situacao: 'concretizada' })
    expect(u1.rotuloDoImposto).toBe('Imposto 6%')
    expect(u2).toMatchObject({ receitaCaixa: 0, imposto: 0, custoDaObra: 5000, terreno: 10000, resultado: -15000, situacao: 'a_venda' })
    expect(r.totais).toMatchObject({ parcial: true, lucroDasConcretizadas: 134700, resultadoDasDemais: -15000, margemDasConcretizadas: 81.9, resultadoQuandoPagar: 119700 })
    expect(r.totais.resultado).toBe(119700)
    const sem = resultadoDaObra(concluida, 'o1', false)
    if (!sem.pronto) throw new Error('x')
    expect(sem.totais.resultado).toBe(139700)
    // relatório em HTML (PDF): nulo sem resultado, e com os totais quando pronto
    expect(resultadoEmHtml(base, 'o1', '2027-01-10')).toBeNull()
    const html = resultadoEmHtml(concluida, 'o1', '2027-01-10')!
    expect(html).toContain('Resultado da obra')
    expect(html).toContain('R$ 119.700,00')
    expect(html).toContain('R$ 139.700,00')
    expect(html).toContain('RESULTADO PARCIAL')
    expect(html).toContain('Ganho e a recuperar')
    expect(html).toContain('Total geral da obra')
    expect(html).toContain('Total sem o terreno')
    expect(html).toContain('Resultado de venda com e sem terreno')
    // com todas as unidades pagas, o resultado é o final, no formato de sempre
    const todas: BaseDados = { ...concluida, unidades: concluida.unidades.filter((u) => u.id === 'u1') }
    const htmlFinal = resultadoEmHtml(todas, 'o1', '2027-01-10')!
    expect(htmlFinal).toContain('RESULTADO FINAL')
    expect(htmlFinal).toContain('Resultado de venda por apartamento')
    expect(htmlFinal).not.toContain('Ganho e a recuperar')
    const completo = resultadoCompleto(concluida, 'o1')
    if (!completo.pronto) throw new Error('x')
    expect(completo.cenarioCom).toMatchObject({ venda: 164400, custo: 44700, resultado: 119700 })
    expect(completo.cenarioSem).toMatchObject({ venda: 164400, custo: 24700, resultado: 139700 })
    expect(completo.m2Privativo).toEqual({ area: 96, custo: 104.17 })
    expect(completo.m2Construido).toBeNull()
    const comArea = resultadoCompleto({ ...concluida, obras: concluida.obras.map((o) => ({ ...o, areaTotal: 125 })) }, 'o1')
    if (!comArea.pronto) throw new Error('x')
    expect(comArea.m2Construido).toEqual({ area: 125, custo: 80 })
    expect(html).not.toContain('Gastos pós-obra')
    // custo da obra: sem a despesa de venda (ITBI na unidade), com e sem terreno
    expect(custoDaObra(base, 'o1')).toMatchObject({ concluida: false, semTerreno: 10000, terreno: 20000, comTerreno: 30000, posObra: 0 })
    expect(custoEmHtml(base, 'o1', '2027-01-10')).toContain('OBRA AINDA EM ANDAMENTO')
    const semUnidade: BaseDados = { ...base, despesas: [...base.despesas, despesa('dv', catDe('ITBI da venda'), 999)] }
    expect(custoDaObra(semUnidade, 'o1')!.comTerreno).toBe(30000)
    expect(custoDaObra(concluida, 'o1')!.m2Privativo).toEqual({ area: 96, sem: 104.17, com: 312.5 })
    const htmlCusto = custoEmHtml(concluida, 'o1', '2027-01-10')!
    expect(htmlCusto).toContain('OBRA CONCLUÍDA')
    expect(htmlCusto).toContain('Divisão de custos')
    expect(htmlCusto).not.toContain('ITBI da venda')
    const comPos: BaseDados = { ...concluida, despesas: [...concluida.despesas, { ...despesa('dpos', outra, 300), posObra: true }] }
    expect(resultadoEmHtml(comPos, 'o1', '2027-01-10')).toContain('Gastos pós-obra')
    expect(custoDaObra(comPos, 'o1')).toMatchObject({ comTerreno: 30000, posObra: 300, totalComPosObra: 30300 })
    const rPos = resultadoDaObra(comPos, 'o1', true)
    if (!rPos.pronto) throw new Error('x')
    expect(rPos.totais).toMatchObject({ posObra: 300, custoDaObra: r.totais.custoDaObra, resultado: 119700, resultadoDepoisDoPosObra: 119400 })
    expect(resultadoEmHtml(comPos, 'o1', '2027-01-10')).not.toContain('Atendimentos de pós-obra')
    const comAtendimento: BaseDados = { ...comPos, atendimentosPosObra: [{ id: 'at1', obraId: 'o1', data: '2027-01-05', local: 'Apto 101', pedido: 'Infiltração', feito: 'Refeito o reboco', quemFez: 'João', situacao: 'resolvido', fotos: [], autorId: 'x', autorNome: 'X', criadoEm: '2027-01-05T10:00:00.000Z' }] }
    const htmlAt = resultadoEmHtml(comAtendimento, 'o1', '2027-01-10')
    expect(htmlAt).toContain('Atendimentos de pós-obra')
    expect(htmlAt).toContain('Refeito o reboco')
    expect(htmlAt).not.toContain('Material de pós-obra')
    const pedido = { id: 'p1', obraId: 'o1', numero: 1, revisao: 1, situacao: 'aprovado', criadoEm: '2027-01-02T10:00:00.000Z', atualizadoEm: '2027-01-02T10:00:00.000Z', decididoEm: '2027-01-03T10:00:00.000Z', fornecedorId: null, desconto: 0, observacao: '', atendimentoId: 'at1', itens: [{ id: 'i1', materialId: 'm', nome: 'Tinta', unidade: 'LT', quantidade: 2, precoUnitario: 150, destino: { tipo: 'pos_obra' } }] } as never
    const htmlMat = resultadoEmHtml({ ...comAtendimento, pedidos: [...comAtendimento.pedidos, pedido] }, 'o1', '2027-01-10')
    expect(htmlMat).toContain('Material de pós-obra')
    expect(htmlMat).toContain('Pedido 1')
    expect(htmlMat).toContain('Apto 101')
    expect(html).toContain('Subtotal · ')
    expect(html).toContain('print-color-adjust: exact')
    expect(html).not.toContain('<img') // sem logomarca enviada, o PDF não leva marca de ninguém
    // no parcial não há a rosca da receita; no final, há
    expect(html).not.toContain('Para onde foi a receita da obra')
    expect(html).toContain('2. Resultado por apartamento')
    expect(htmlFinal).toContain('1. Para onde foi a receita da obra')
    expect(htmlFinal).toContain('3. Resultado por apartamento')
    expect(html).toContain('Orçado × realizado')
    expect(html).toContain('Total das etapas')
    expect(resultadoEmHtml(concluida, 'o1', '2027-01-10')).toContain('R$ 139.700,00')
    // parcela baixada sem pagamento sai da receita e aparece como perda
    const venda = concluida.vendasUnidade.find((v) => v.id === vendaId)!
    const bx = baixarParcelaDoExtra(concluida, admin, vendaId, venda.extraDoCliente!.parcelas[0]!.id, { data: '10/03/2027', motivo: 'sem condições' })
    if (!bx.ok) throw new Error(bx.erro)
    const rb = resultadoDaObra(bx.base, 'o1', true)
    if (!rb.pronto) throw new Error('x')
    expect(rb.totais).toMatchObject({ receitaExtra: 7200, perdaComInadimplencia: 7200, resultado: 112500 })
    // RET: alíquota por venda (1% padrão, 4% escolhido); fora do RET não aceita
    expect(definirAliquotaDoRet(concluida, admin, vendaId, 4).ok).toBe(false)
    const ret: BaseDados = { ...concluida, dadosFiscaisObra: [{ id: 'o1', obraId: 'o1', regime: 'ret' }] }
    const r1 = resultadoDaObra(ret, 'o1', true)
    if (!r1.pronto) throw new Error('x')
    expect(r1.unidades.find((u) => u.unidadeId === 'u1')).toMatchObject({ imposto: 1500, rotuloDoImposto: 'RET 1%' })
    const a4 = definirAliquotaDoRet(ret, admin, vendaId, 4)
    if (!a4.ok) throw new Error(a4.erro)
    const r4 = resultadoDaObra(a4.base, 'o1', true)
    if (!r4.pronto) throw new Error('x')
    expect(r4.unidades.find((u) => u.unidadeId === 'u1')).toMatchObject({ imposto: 6000, rotuloDoImposto: 'RET 4%' })
    // percentual da obra fora do RET
    const doze: BaseDados = { ...concluida, dadosFiscaisObra: [{ id: 'o1', obraId: 'o1', regime: 'spe', impostoPercentual: 4.5 }] }
    const r45 = resultadoDaObra(doze, 'o1', true)
    if (!r45.pronto) throw new Error('x')
    expect(r45.unidades.find((u) => u.unidadeId === 'u1')!.imposto).toBe(6750)
    // unidade sem área bloqueia
    const semArea: BaseDados = { ...concluida, unidades: concluida.unidades.map((u) => (u.id === 'u2' ? { ...u, area: null } : u)) }
    const bloq = resultadoDaObra(semArea, 'o1', true)
    expect(bloq.pronto).toBe(false)
    if (!bloq.pronto) expect(bloq.motivos.join(' ')).toContain('área privativa')
  })

})
