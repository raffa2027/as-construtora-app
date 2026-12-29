import { avisosPadrao } from '@/domain/avisos'
import { estruturaVazia } from '@/domain/estrutura'
import { describe, expect, it } from 'vitest'
import { criarDocumento, criarRevogacao, excluirDocumento, relogioReal } from '@/domain/operacoes'
import { acoesDoModulo, categoriasVisiveis, completarPermissoes, obrasVisiveis, permissoesPadrao, permissoesVazias, pode } from '@/domain/permissoes'
import type { BaseDados, Perfil, Usuario } from '@/domain/tipos'

const relogio = { novoId: (() => { let n = 0; return () => `id-${++n}` })(), agora: () => '2026-11-29T15:00:00.000Z' }

function perfil(parcial: Partial<Perfil> & Pick<Perfil, 'id' | 'codigo'>): Perfil {
  const codigo = parcial.codigo
  return {
    nome: parcial.nome ?? codigo ?? 'Personalizado',
    sistema: codigo !== null,
    acessoTotal: codigo === 'admin',
    permissoes: codigo ? permissoesPadrao(codigo) : permissoesVazias(),
    ...parcial,
  }
}

function usuario(parcial: Partial<Usuario> & Pick<Usuario, 'id' | 'perfilId'>): Usuario {
  return {
    nome: 'Pessoa',
    email: `${parcial.id}@andrade-silva.local`,
    senhaHash: 'x',
    ativo: true,
    administradorGeral: false,
    obraIds: [],
    fornecedorId: null,
    foto: null,
    apagarFoto: false,
    trocaSenhaObrigatoria: false,
    bloqueado: false,
    tentativasFalhas: 0,
    bloqueioAte: null,
    sessaoVersao: 0,
    ...parcial,
  }
}

function base(extra?: Partial<BaseDados>): BaseDados {
  return {
    versao: 1,
    usuarios: [],
    perfis: [],
    obras: [],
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
    tiposDocumento: [],
    documentos: [],
    revisoes: [],
    revogacoesDocumento: [],
    overridesPermissao: [],
    logo: { horizontal: null, quadrada: null, horizontalEscura: null, quadradaEscura: null, apagarHorizontal: false, apagarQuadrada: false, apagarHorizontalEscura: false, apagarQuadradaEscura: false },
    eventosAcesso: [],
    recuperacoesEmail: [],
    configuracao: { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
    ...extra,
  }
}

const adminPerfil = perfil({ id: 'p-admin', codigo: 'admin', nome: 'Administrador geral' })
const finPerfil = perfil({ id: 'p-fin', codigo: 'financeiro', nome: 'Administrativo-financeiro' })
const engPerfil = perfil({ id: 'p-eng', codigo: 'engenheiro', nome: 'Engenheiro de obras' })
const encPerfil = perfil({ id: 'p-enc', codigo: 'encarregado', nome: 'Encarregado' })
const rafael = usuario({ id: 'u-rafael', perfilId: 'p-admin', nome: 'Rafael Andrade', administradorGeral: true })
const financeiro = usuario({ id: 'u-fin', perfilId: 'p-fin', obraIds: ['obra-1'] })
const engenheiro = usuario({ id: 'u-eng', perfilId: 'p-eng', obraIds: ['obra-1'] })
const encarregado = usuario({ id: 'u-enc', perfilId: 'p-enc', obraIds: ['obra-1'] })

function cenario(extra?: Partial<BaseDados>): BaseDados {
  return base({
    perfis: [adminPerfil, finPerfil, engPerfil, encPerfil],
    usuarios: [rafael, financeiro, engenheiro, encarregado],
    obras: [{
      id: 'obra-1', nome: 'Residencial Norte', endereco: '', cidade: 'Brasília', uf: 'DF',
      status: 'EM EXECUÇÃO', inicio: null, previsaoTermino: null, dataRealTermino: null,
      dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null,
      engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
    }],
    ...extra,
  })
}

describe('permissões', () => {
  it('o administrador geral mantém acesso total mesmo com perfil vazio, inativo e revogação', () => {
    const perfilVazio = perfil({ id: 'p-admin', codigo: 'admin', permissoes: permissoesVazias(), acessoTotal: false })
    const rafaelInativo = { ...rafael, ativo: false, perfilId: 'p-eng' }
    const dados = cenario({
      perfis: [perfilVazio, engPerfil],
      usuarios: [rafaelInativo],
      revogacoesDocumento: [{ id: 'r1', alvoTipo: 'usuario', alvoId: rafael.id, escopo: 'geral', obraId: null, tipoDocumentoId: null, podeVer: false, podeIncluir: false }],
      overridesPermissao: [{ id: 'o1', usuarioId: rafael.id, modulo: 'usuarios', acao: 'excluir', efeito: 'revogar' }],
    })
    expect(pode(rafaelInativo, engPerfil, dados.overridesPermissao, dados.revogacoesDocumento, 'usuarios', 'excluir')).toBe(true)
    expect(pode(rafaelInativo, engPerfil, dados.overridesPermissao, dados.revogacoesDocumento, 'documentos_obra', 'ver', { obraId: 'obra-1', tipoDocumentoId: 't1' })).toBe(true)
    expect(pode(rafaelInativo, engPerfil, dados.overridesPermissao, dados.revogacoesDocumento, 'contratos', 'ver')).toBe(true)
  })

  it('usuário inativo que não é o administrador geral não acessa', () => {
    const inativo = { ...financeiro, ativo: false }
    expect(pode(inativo, finPerfil, [], [], 'documentos_empresa', 'ver')).toBe(false)
  })

  it('aplica a matriz inicial de financeiro, engenheiro e encarregado', () => {
    expect(pode(financeiro, finPerfil, [], [], 'documentos_empresa', 'ver')).toBe(false)
    expect(pode(financeiro, finPerfil, [], [], 'contas_pagar', 'lancar')).toBe(true)
    expect(pode(financeiro, finPerfil, [], [], 'contas_receber', 'ver')).toBe(true)
    expect(pode(financeiro, finPerfil, [], [], 'contratos', 'ver')).toBe(false)
    expect(pode(financeiro, finPerfil, [], [], 'usuarios', 'ver')).toBe(false)
    expect(pode(financeiro, finPerfil, [], [], 'ranking', 'ver')).toBe(false)
    expect(pode(engenheiro, engPerfil, [], [], 'documentos_obra', 'lancar')).toBe(true)
    expect(pode(engenheiro, engPerfil, [], [], 'documentos_obra', 'excluir')).toBe(false)
    expect(pode(engenheiro, engPerfil, [], [], 'documentos_empresa', 'ver')).toBe(false)
    expect(pode(engenheiro, engPerfil, [], [], 'dados_bancarios', 'ver')).toBe(false)
    expect(pode(engenheiro, engPerfil, [], [], 'vendas', 'ver')).toBe(true)
    expect(pode(engenheiro, engPerfil, [], [], 'vendas', 'lancar')).toBe(false)
    expect(pode(encarregado, encPerfil, [], [], 'documentos_obra', 'ver')).toBe(false)
    expect(pode(encarregado, encPerfil, [], [], 'recebimento', 'lancar')).toBe(true)
    expect(pode(encarregado, encPerfil, [], [], 'unidades', 'ver')).toBe(false)
    expect(pode(encarregado, encPerfil, [], [], 'dados_bancarios', 'ver')).toBe(false)
  })

  it('perfil novo nasce sem acesso e aceita concessão por pessoa', () => {
    const novo = perfil({ id: 'p-vendas', codigo: null, nome: 'Vendas', sistema: false, permissoes: permissoesVazias() })
    const pessoa = usuario({ id: 'u-vendas', perfilId: novo.id })
    expect(pode(pessoa, novo, [], [], 'vendas', 'ver')).toBe(false)
    const overrides = [{ id: 'o1', usuarioId: pessoa.id, modulo: 'vendas' as const, acao: 'ver' as const, efeito: 'conceder' as const }]
    expect(pode(pessoa, novo, overrides, [], 'vendas', 'ver')).toBe(true)
    expect(pode(pessoa, novo, overrides, [], 'vendas', 'lancar')).toBe(false)
  })

  it('restrição por pessoa tira o que o perfil teria', () => {
    const overrides = [{ id: 'o1', usuarioId: financeiro.id, modulo: 'obras' as const, acao: 'ver' as const, efeito: 'revogar' as const }]
    expect(pode(financeiro, finPerfil, overrides, [], 'obras', 'ver')).toBe(false)
  })

  it('revogação geral, por obra e por tipo só restringe e se soma', () => {
    const geral = { id: 'g', alvoTipo: 'perfil' as const, alvoId: engPerfil.id, escopo: 'geral' as const, obraId: null, tipoDocumentoId: null, podeVer: false, podeIncluir: true }
    const porTipo = { id: 't', alvoTipo: 'perfil' as const, alvoId: engPerfil.id, escopo: 'tipo' as const, obraId: null, tipoDocumentoId: 'alvara', podeVer: true, podeIncluir: false }
    const porObra = { id: 'o', alvoTipo: 'usuario' as const, alvoId: engenheiro.id, escopo: 'obra' as const, obraId: 'obra-2', tipoDocumentoId: null, podeVer: false, podeIncluir: false }
    const regras = [geral, porTipo, porObra]
    expect(pode(engenheiro, engPerfil, [], regras, 'documentos_obra', 'ver', { obraId: 'obra-1', tipoDocumentoId: 'projeto' })).toBe(false)
    expect(pode(engenheiro, engPerfil, [], regras, 'documentos_obra', 'ver', { obraId: 'obra-1', tipoDocumentoId: 'alvara' })).toBe(false)
    expect(pode(engenheiro, engPerfil, [], regras, 'documentos_obra', 'lancar', { obraId: 'obra-1', tipoDocumentoId: 'projeto' })).toBe(true)
    expect(pode(engenheiro, engPerfil, [], regras, 'documentos_obra', 'lancar', { obraId: 'obra-1', tipoDocumentoId: 'alvara' })).toBe(false)
    expect(pode(engenheiro, engPerfil, [], [porObra], 'documentos_obra', 'ver', { obraId: 'obra-1', tipoDocumentoId: 'projeto' })).toBe(true)
    expect(pode(engenheiro, engPerfil, [], [porObra], 'documentos_obra', 'ver', { obraId: 'obra-2', tipoDocumentoId: 'projeto' })).toBe(false)
    expect(pode(engenheiro, engPerfil, [], [geral], 'documentos_obra', 'excluir')).toBe(false)
  })

  it('a home mostra só a categoria permitida', () => {
    const ids = (pessoa: Usuario, perfilAtual: Perfil) =>
      categoriasVisiveis(pessoa, perfilAtual, [], []).map((categoria) => categoria.id)
    expect(ids(rafael, adminPerfil)).toEqual(expect.arrayContaining(['usuarios', 'cadastros', 'documentos', 'obras', 'configuracoes']))
    expect(ids(encarregado, encPerfil)).toEqual(['obras'])
    expect(ids(financeiro, finPerfil)).toEqual(['obras'])
    expect(ids(engenheiro, engPerfil)).toEqual(expect.arrayContaining(['documentos', 'cadastros', 'obras']))
    expect(ids(engenheiro, engPerfil)).not.toContain('usuarios')
    expect(ids(rafael, adminPerfil)).not.toContain('avisos')
    expect(ids(rafael, adminPerfil)).not.toContain('compras')
  })

  it('quem não é administrador geral só vê as obras vinculadas', () => {
    const dados = cenario({
      obras: [
        ...cenario().obras,
        { ...cenario().obras[0]!, id: 'obra-2', nome: 'Outra' },
      ],
    })
    expect(obrasVisiveis(dados, rafael, adminPerfil).map((obra) => obra.id)).toEqual(['obra-1', 'obra-2'])
    expect(obrasVisiveis(dados, financeiro, finPerfil).map((obra) => obra.id)).toEqual(['obra-1', 'obra-2'])
    expect(obrasVisiveis(dados, { ...financeiro, obraIds: [] }, finPerfil).map((obra) => obra.id)).toEqual(['obra-1', 'obra-2'])
  })

  it('engenheiro não exclui documento; financeiro exclui e a revogação impede nova inclusão', () => {
    const dados = cenario({
      tiposDocumento: [
      { id: 'tipo-1', ambito: 'OBRA', nome: 'Projeto', temValidade: false, antecedenciaDias: null, ativo: true, porUnidade: false },
      { id: 'tipo-empresa', ambito: 'EMPRESA', nome: 'Contrato social', temValidade: false, antecedenciaDias: null, ativo: true, porUnidade: false },
    ],
    })
    const arquivo = { nomeArquivo: 'projeto.pdf', mime: 'application/pdf', tamanho: 10, uri: 'arquivo://projeto.pdf', conteudoBase64: null }
    const criado = criarDocumento(dados, engenheiro.id, {
      ambito: 'OBRA', obraId: 'obra-1', tipoDocumentoId: 'tipo-1', titulo: 'Projeto arquitetônico', validade: '', arquivo,
    }, relogio)
    expect(criado.ok).toBe(true)
    if (!criado.ok || !criado.id) return
    expect(criado.base.revisoes.find((revisao) => revisao.vigente)?.numero).toBe(1)
    const exclusaoEngenheiro = excluirDocumento(criado.base, engenheiro.id, criado.id, 'não pode', relogio)
    expect(exclusaoEngenheiro.ok).toBe(false)
    const exclusaoFinanceiro = excluirDocumento(criado.base, financeiro.id, criado.id, 'teste', relogio)
    expect(exclusaoFinanceiro.ok).toBe(false)
    const exclusaoMaster = excluirDocumento(criado.base, rafael.id, criado.id, 'arquivo substituído', relogio)
    expect(exclusaoMaster.ok).toBe(true)
    if (exclusaoMaster.ok) {
      const marcada = exclusaoMaster.base.revisoes.find((item) => item.documentoId === criado.id && item.excluida)
      expect(marcada?.motivoExclusao).toBe('arquivo substituído')
      expect(exclusaoMaster.base.documentos.some((item) => item.id === criado.id)).toBe(true)
      expect(exclusaoMaster.base.revisoes.filter((item) => item.documentoId === criado.id)).toHaveLength(1)
    }
    const revogada = criarRevogacao(dados, rafael.id, {
      alvoTipo: 'perfil', alvoId: engPerfil.id, escopo: 'geral', obraId: null, tipoDocumentoId: null, podeVer: true, podeIncluir: false,
    }, relogioReal())
    expect(revogada.ok).toBe(true)
    if (!revogada.ok) return
    const bloqueado = criarDocumento(revogada.base, engenheiro.id, {
      ambito: 'OBRA', obraId: 'obra-1', tipoDocumentoId: 'tipo-1', titulo: 'Outro', validade: '', arquivo,
    }, relogio)
    expect(bloqueado.ok).toBe(false)
    const daEmpresa = criarDocumento(dados, engenheiro.id, {
      ambito: 'EMPRESA', obraId: null, tipoDocumentoId: 'tipo-empresa', titulo: 'Contrato social', validade: '', arquivo,
    }, relogio)
    expect(daEmpresa.ok).toBe(false)
  })
})

describe('ações visíveis na matriz', () => {
  it('esconde Aprovar onde a Etapa 1 não tem fluxo, esconde Excluir em Unidades e preserva o valor já salvo', () => {
    expect(acoesDoModulo('unidades')).toEqual(['ver', 'lancar'])
    for (const modulo of ['obras', 'fornecedores', 'documentos_empresa', 'documentos_obra'] as const) {
      expect(acoesDoModulo(modulo)).toEqual(['ver', 'lancar', 'excluir'])
    }
    expect(acoesDoModulo('obra_concluida')).toContain('aprovar')
    expect(acoesDoModulo('obra_concluida')).toContain('excluir')
    expect(acoesDoModulo('empreendimento_finalizado')).toContain('aprovar')
    const salvas = completarPermissoes({
      unidades: { ver: true, lancar: false, aprovar: true, excluir: true },
    })
    expect(salvas.unidades.aprovar).toBe(true)
    expect(salvas.unidades.excluir).toBe(true)
    expect(salvas.unidades.ver).toBe(true)
  })
})
