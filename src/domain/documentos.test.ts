import { avisosPadrao } from '@/domain/avisos'
import { describe, expect, it } from 'vitest'
import { alertasDeDocumentos, ordenarEmAndamento, textoAlertas } from '@/domain/andamento'
import { marcarVigente, rotuloRevisao, situacaoValidade, textoSituacaoValidade, validarAntecedencia, validarValidade } from '@/domain/documentos'
import { atualizarObra, criarDocumento, criarObra, excluirDocumento, novaRevisao, type EntradaObra } from '@/domain/operacoes'
import { entradaEstruturaVazia, estruturaVazia } from '@/domain/estrutura'
import { permissoesPadrao } from '@/domain/permissoes'
import type { BaseDados, RevisaoDocumento } from '@/domain/tipos'

const relogio = { novoId: (() => { let n = 0; return () => `id-${++n}` })(), agora: () => '2026-11-29T18:04:00.000Z' }

function dados(): BaseDados {
  return {
    versao: 1,
    perfis: [
      { id: 'p-admin', nome: 'Administrador geral', codigo: 'admin', sistema: true, acessoTotal: true, permissoes: permissoesPadrao('admin') },
      { id: 'p-eng', nome: 'Engenheiro de obras', codigo: 'engenheiro', sistema: true, acessoTotal: false, permissoes: permissoesPadrao('engenheiro') },
    ],
    usuarios: [
      { id: 'u-rafael', nome: 'Rafael Andrade', email: 'rafael@andrade-silva.local', senhaHash: 'x', perfilId: 'p-admin', ativo: true, administradorGeral: true, obraIds: [], fornecedorId: null, foto: null, apagarFoto: false, trocaSenhaObrigatoria: false, bloqueado: false, tentativasFalhas: 0, bloqueioAte: null, sessaoVersao: 0 },
      { id: 'u-eng', nome: 'Engenheiro', email: 'eng@andrade-silva.local', senhaHash: 'x', perfilId: 'p-eng', ativo: true, administradorGeral: false, obraIds: ['obra-1'], fornecedorId: null, foto: null, apagarFoto: false, trocaSenhaObrigatoria: false, bloqueado: false, tentativasFalhas: 0, bloqueioAte: null, sessaoVersao: 0 },
    ],
    obras: [{
      id: 'obra-1', nome: 'Obra', endereco: '', cidade: '', uf: '', status: 'EM PLANEJAMENTO', inicio: null,
      previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
      areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
    }],
    unidades: [],
    etapas: [],
    avancos: [],
    diarios: [],
    atendimentosPosObra: [],
    entradasEstoque: [],
    funcoesEquipe: [],
    modeloEtapas: [],
    orcamentos: [],
    materiais: [],
    tiposMaterial: [],
    recebimentos: [],
    alteracoesParceiro: [],
    gruposDespesa: [],
    categoriasDespesa: [],
    despesas: [],
    atividadesEmpreitada: [],
    contratosEmpreitada: [],
    pagamentosEmpreitada: [], contratosServico: [], pagamentosCompra: [], condicoesPagamento: [], contasRecorrentes: [], dadosFiscaisObra: [], empresas: [], matriculasUnidade: [], configuracoesVendas: [], laudosUnidade: [], vendasUnidade: [], mensagens: [], mensagensApagadas: [], leiturasConversa: [], planosPagamentoCompra: [],
    saidasEstoque: [],
    pedidos: [],
    avisos: avisosPadrao(),
    pessoas: [],
    tiposDocumento: [
      { id: 'licenca', ambito: 'OBRA', nome: 'Licença', temValidade: true, antecedenciaDias: 120, ativo: true, porUnidade: false },
      { id: 'projeto', ambito: 'OBRA', nome: 'Projeto', temValidade: false, antecedenciaDias: null, ativo: true, porUnidade: false },
    ],
    documentos: [],
    revisoes: [],
    revogacoesDocumento: [],
    overridesPermissao: [],
    logo: { horizontal: null, quadrada: null, horizontalEscura: null, quadradaEscura: null, apagarHorizontal: false, apagarQuadrada: false, apagarHorizontalEscura: false, apagarQuadradaEscura: false },
    eventosAcesso: [],
    recuperacoesEmail: [],
    configuracao: { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
  }
}

const arquivo = { nomeArquivo: 'licenca.pdf', mime: 'application/pdf', tamanho: 20, uri: 'arquivo://licenca.pdf', conteudoBase64: null }

describe('revisões de documento', () => {
  it('a primeira revisão é a rev. 01 vigente e a nova substitui sem apagar o histórico', () => {
    const criado = criarDocumento(dados(), 'u-eng', {
      ambito: 'OBRA', obraId: 'obra-1', tipoDocumentoId: 'projeto', titulo: 'Arquitetônico', validade: '', arquivo,
    }, relogio)
    expect(criado.ok).toBe(true)
    if (!criado.ok || !criado.id) return
    expect(criado.base.revisoes).toHaveLength(1)
    expect(rotuloRevisao(criado.base.revisoes[0]!.numero)).toBe('rev. 01')
    expect(criado.base.revisoes[0]!.vigente).toBe(true)
    expect(criado.base.revisoes[0]!.autorNome).toBe('Engenheiro')

    const segunda = novaRevisao(criado.base, 'u-rafael', criado.id, {
      validade: '',
      arquivo: { ...arquivo, nomeArquivo: 'arquitetonico-r2.pdf' },
    }, relogio)
    expect(segunda.ok).toBe(true)
    if (!segunda.ok) return
    const revisoes = segunda.base.revisoes.filter((item) => item.documentoId === criado.id)
    expect(revisoes).toHaveLength(2)
    expect(revisoes.filter((item) => item.vigente)).toHaveLength(1)
    expect(revisoes.find((item) => item.vigente)?.numero).toBe(2)
    expect(rotuloRevisao(2)).toBe('rev. 02')
    expect(revisoes.find((item) => item.numero === 1)?.autorNome).toBe('Engenheiro')
  })

  it('validade é obrigatória só quando o tipo tem validade', () => {
    expect(validarValidade({ temValidade: true }, '').ok).toBe(false)
    expect(validarValidade({ temValidade: true }, '15/03/2027')).toEqual({ ok: true, validade: '2027-03-15' })
    expect(validarValidade({ temValidade: false }, '15/03/2027')).toEqual({ ok: true, validade: null })
    expect(validarAntecedencia(true, '').ok).toBe(false)
    expect(validarAntecedencia(true, '120')).toEqual({ ok: true, dias: 120 })
    expect(validarAntecedencia(false, '')).toEqual({ ok: true, dias: null })

    const semData = criarDocumento(dados(), 'u-eng', {
      ambito: 'OBRA', obraId: 'obra-1', tipoDocumentoId: 'licenca', titulo: 'Licença', validade: '', arquivo,
    }, relogio)
    expect(semData.ok).toBe(false)
  })

  it('marca uma única vigente mesmo se o histórico vier inconsistente', () => {
    const anteriores: RevisaoDocumento[] = [
      { id: 'a', documentoId: 'd', numero: 1, nomeArquivo: 'a.pdf', mime: 'application/pdf', tamanho: 1, uri: 'a', conteudoBase64: null, criadaEm: '2026-11-01T00:00:00.000Z', autorId: 'u', autorNome: 'A', vigente: true, excluida: false, excluidaEm: null, excluidaPorId: null, excluidaPorNome: null, motivoExclusao: null },
    ]
    const nova: RevisaoDocumento = { ...anteriores[0]!, id: 'b', numero: 2, vigente: true }
    const resultado = marcarVigente(anteriores, nova)
    expect(resultado.filter((item) => item.vigente).map((item) => item.numero)).toEqual([2])
  })
})

function entradaObra(equipeIds: string[]): EntradaObra {
  return {
    nome: 'Residencial Norte',
    endereco: '',
    cidade: '',
    uf: '',
    status: 'EM PLANEJAMENTO',
    inicio: '',
    previsaoTermino: '',
    dataInicioVendas: '',
    areaTotal: '',
    capitalInvestido: '',
    engenheiroId: null,
    observacoes: '',
    campos: [],
    estrutura: entradaEstruturaVazia(),
    equipeIds,
  }
}

describe('equipe da obra', () => {
  it('grava a equipe no mesmo obraIds da ficha do usuário e ignora o master', () => {
    const criada = criarObra(dados(), 'u-rafael', entradaObra(['u-eng', 'u-rafael']), relogio)
    expect(criada.ok).toBe(true)
    if (!criada.ok || !criada.id) return
    const engenheiro = criada.base.usuarios.find((item) => item.id === 'u-eng')
    const master = criada.base.usuarios.find((item) => item.id === 'u-rafael')
    expect(engenheiro?.obraIds).toContain(criada.id)
    expect(engenheiro?.obraIds).toContain('obra-1')
    expect(master?.obraIds).toEqual([])

    const bloqueada = atualizarObra(criada.base, 'u-eng', criada.id, entradaObra([]))
    expect(bloqueada.ok).toBe(true)
    if (!bloqueada.ok) return
    expect(bloqueada.base.usuarios.find((item) => item.id === 'u-eng')?.obraIds).toContain(criada.id)

    const retirada = atualizarObra(criada.base, 'u-rafael', criada.id, entradaObra([]))
    expect(retirada.ok).toBe(true)
    if (!retirada.ok) return
    expect(retirada.base.usuarios.find((item) => item.id === 'u-eng')?.obraIds).toEqual(['obra-1'])
  })
})

describe('datas da obra', () => {
  it('não salva a obra com data impossível, ao criar nem ao editar', () => {
    for (const campo of ['inicio', 'previsaoTermino', 'dataInicioVendas'] as const) {
      for (const ruim of ['15/00/2023', '00/05/2023', '31/02/2026', '15/13/2023']) {
        const recusada = criarObra(dados(), 'u-rafael', { ...entradaObra([]), [campo]: ruim }, relogio)
        expect(recusada.ok, `${campo} ${ruim}`).toBe(false)
      }
    }
    const criada = criarObra(dados(), 'u-rafael', { ...entradaObra([]), inicio: '15/05/2023', previsaoTermino: '20/12/2026' }, relogio)
    expect(criada.ok).toBe(true)
    if (!criada.ok || !criada.id) return
    const editada = atualizarObra(criada.base, 'u-rafael', criada.id, { ...entradaObra([]), inicio: '15/00/2023' })
    expect(editada.ok).toBe(false)
  })
})

describe('documento por unidade', () => {
  function baseComVistoria(): BaseDados {
    const base = dados()
    return {
      ...base,
      obras: [...base.obras, { ...base.obras[0]!, id: 'obra-2', nome: 'Outra obra' }],
      unidades: [
        { id: 'ap-101', obraId: 'obra-1', bloco: 'A', andar: '1º andar', numero: '101', caracteristicas: '', area: null, valorPedido: null, dataDisponibilidade: null, valoresCampos: [], andarOuBloco: 'A · 1º andar', tipologia: '' },
        { id: 'ap-201', obraId: 'obra-2', bloco: '', andar: 'Térreo', numero: '201', caracteristicas: '', area: null, valorPedido: null, dataDisponibilidade: null, valoresCampos: [], andarOuBloco: 'Térreo', tipologia: '' },
      ],
      tiposDocumento: [...base.tiposDocumento, { id: 'vistoria', ambito: 'OBRA', nome: 'Vistoria da Caixa', temValidade: true, antecedenciaDias: 30, ativo: true, porUnidade: true }],
    }
  }
  const entrada = { ambito: 'OBRA' as const, obraId: 'obra-1', tipoDocumentoId: 'vistoria', titulo: 'Vistoria da Caixa – Apto 101', validade: '31/12/2030', arquivo }

  it('exige a unidade e que ela seja da obra escolhida', () => {
    const sem = criarDocumento(baseComVistoria(), 'u-rafael', { ...entrada, unidadeId: null }, relogio)
    expect(sem.ok).toBe(false)
    const deOutraObra = criarDocumento(baseComVistoria(), 'u-rafael', { ...entrada, unidadeId: 'ap-201' }, relogio)
    expect(deOutraObra.ok).toBe(false)
  })

  it('grava a unidade e mantém a unidade nas revisões novas', () => {
    const criado = criarDocumento(baseComVistoria(), 'u-rafael', { ...entrada, unidadeId: 'ap-101' }, relogio)
    expect(criado.ok).toBe(true)
    if (!criado.ok || !criado.id) return
    expect(criado.base.documentos[0]?.unidadeId).toBe('ap-101')
    const revisao = novaRevisao(criado.base, 'u-rafael', criado.id, { validade: '31/12/2031', arquivo }, relogio)
    expect(revisao.ok).toBe(true)
    if (!revisao.ok) return
    expect(revisao.base.documentos[0]?.unidadeId).toBe('ap-101')
    expect(revisao.base.revisoes.filter((item) => item.documentoId === criado.id)).toHaveLength(2)
  })

  it('recusa um segundo documento do mesmo tipo para a mesma unidade', () => {
    const criado = criarDocumento(baseComVistoria(), 'u-rafael', { ...entrada, unidadeId: 'ap-101' }, relogio)
    expect(criado.ok).toBe(true)
    if (!criado.ok) return
    const repetido = criarDocumento(criado.base, 'u-rafael', { ...entrada, unidadeId: 'ap-101', titulo: 'Outra vistoria' }, relogio)
    expect(repetido.ok).toBe(false)
  })

  it('documento de tipo comum não guarda unidade', () => {
    const comum = criarDocumento(baseComVistoria(), 'u-rafael', { ambito: 'OBRA', obraId: 'obra-1', tipoDocumentoId: 'projeto', titulo: 'Projeto', validade: '', arquivo, unidadeId: 'ap-101' }, relogio)
    expect(comum.ok).toBe(true)
    if (comum.ok) expect(comum.base.documentos[0]?.unidadeId).toBeNull()
  })
})

describe('documento sem tipo', () => {
  const entrada = { ambito: 'OBRA' as const, obraId: 'obra-1', tipoDocumentoId: '', titulo: 'Alvará de construção', arquivo }

  it('salva sem validade', () => {
    const criado = criarDocumento(dados(), 'u-eng', { ...entrada, validade: '' }, relogio)
    expect(criado.ok && criado.base.documentos[0]!.validade).toBe(null)
  })

  it('avisa 30 dias antes quando não se informa o prazo, e guarda o prazo informado', () => {
    const padrao = criarDocumento(dados(), 'u-eng', { ...entrada, validade: '31/12/2026' }, relogio)
    expect(padrao.ok && padrao.base.documentos[0]!.antecedenciaDias).toBe(30)
    const informado = criarDocumento(dados(), 'u-eng', { ...entrada, validade: '31/12/2026', antecedencia: '60' }, relogio)
    expect(informado.ok && informado.base.documentos[0]!.antecedenciaDias).toBe(60)
    if (informado.ok) expect(alertasDeDocumentos(informado.base, 'obra-1', '2026-11-15')).toEqual({ vencidos: 0, avisar: 1 })
  })

  it('mantém o prazo do aviso na nova revisão', () => {
    const criado = criarDocumento(dados(), 'u-eng', { ...entrada, validade: '31/12/2026', antecedencia: '60' }, relogio)
    if (!criado.ok || !criado.id) throw new Error('não criou')
    const revisado = novaRevisao(criado.base, 'u-eng', criado.id, { validade: '31/12/2027', arquivo }, relogio)
    expect(revisado.ok && revisado.base.documentos[0]).toMatchObject({ validade: '2027-12-31', antecedenciaDias: 60 })
  })
})

describe('documento sem arquivo', () => {
  const entrada = { ambito: 'OBRA' as const, obraId: 'obra-1', tipoDocumentoId: '', titulo: 'Vistoria da Caixa', validade: '', arquivo: null }
  function criar() {
    const criado = criarDocumento(dados(), 'u-rafael', entrada, relogio)
    if (!criado.ok || !criado.id) throw new Error('não criou')
    return { base: criado.base, id: criado.id }
  }

  it('salva sem revisão e aceita atualizar só a validade', () => {
    const { base, id } = criar()
    expect(base.revisoes).toHaveLength(0)
    const comValidade = novaRevisao(base, 'u-rafael', id, { validade: '31/12/2026', arquivo: null }, relogio)
    expect(comValidade.ok && comValidade.base.documentos[0]!.validade).toBe('2026-12-31')
  })

  it('depois que tem arquivo, a nova revisão exige arquivo', () => {
    const { base, id } = criar()
    const anexado = novaRevisao(base, 'u-rafael', id, { validade: '', arquivo }, relogio)
    if (!anexado.ok) throw new Error('não anexou')
    expect(novaRevisao(anexado.base, 'u-rafael', id, { validade: '', arquivo: null }, relogio).ok).toBe(false)
  })

  it('excluir tira o registro da lista, sem pedir motivo', () => {
    const { base, id } = criar()
    const excluido = excluirDocumento(base, 'u-rafael', id, '', relogio)
    expect(excluido.ok && excluido.base.documentos).toHaveLength(0)
  })
})

describe('situação da validade', () => {
  it('classifica vencido, a avisar e em dia', () => {
    expect(situacaoValidade(null, 30, '2026-12-02').situacao).toBe('sem')
    expect(situacaoValidade('2026-12-01', 30, '2026-12-02')).toEqual({ situacao: 'vencido', dias: 1 })
    expect(situacaoValidade('2026-12-20', 30, '2026-12-02')).toEqual({ situacao: 'avisar', dias: 18 })
    expect(situacaoValidade('2027-06-01', 30, '2026-12-02').situacao).toBe('ok')
    expect(situacaoValidade('2026-12-20', null, '2026-12-02').situacao).toBe('ok')
    expect(textoSituacaoValidade(situacaoValidade('2026-12-01', 30, '2026-12-02'))).toBe('VENCIDO há 1 dia')
    expect(textoSituacaoValidade(situacaoValidade('2026-12-02', 30, '2026-12-02'))).toBe('vence hoje')
  })
})

describe('obras em andamento', () => {
  it('lista só as não encerradas, paralisadas primeiro, e conta os alertas de documento', () => {
    const base = dados()
    const obra = base.obras[0]!
    const lista = ordenarEmAndamento([
      { ...obra, id: 'a', nome: 'Beta', status: 'EM EXECUÇÃO' },
      { ...obra, id: 'b', nome: 'Alfa', status: 'OBRA CONCLUÍDA' },
      { ...obra, id: 'c', nome: 'Gama', status: 'PARALISADA' },
      { ...obra, id: 'd', nome: 'Delta', status: 'EM PLANEJAMENTO' },
    ])
    expect(lista.map((item) => item.id)).toEqual(['c', 'a', 'd'])
    const comDocs = {
      ...base,
      documentos: [
        { id: 'd1', ambito: 'OBRA' as const, obraId: 'obra-1', tipoDocumentoId: 'licenca', titulo: 'Licença', validade: '2026-11-01', unidadeId: null },
        { id: 'd2', ambito: 'OBRA' as const, obraId: 'obra-1', tipoDocumentoId: 'licenca', titulo: 'Licença 2', validade: '2026-12-20', unidadeId: null },
        { id: 'd3', ambito: 'OBRA' as const, obraId: 'obra-1', tipoDocumentoId: 'projeto', titulo: 'Projeto', validade: null, unidadeId: null },
      ],
    }
    expect(alertasDeDocumentos(comDocs, 'obra-1', '2026-12-02')).toEqual({ vencidos: 1, avisar: 1 })
    expect(textoAlertas({ vencidos: 1, avisar: 1 })).toBe('1 documento vencido · 1 vence em breve')
  })
})
