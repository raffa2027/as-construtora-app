import { avisosPadrao } from '@/domain/avisos'
import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { criarUsuario, atualizarUsuario, relogioReal, salvarPessoa, type EntradaUsuario } from '@/domain/operacoes'
import { alternarPapel, camposDoCadastro, cnpjValido, cpfValido, dadosParaPagamento, formatarCnpj, formatarCpf, formatarTelefone, nomeExibicaoPessoa, rascunhoVazio, telefoneValido, validarPessoa } from '@/domain/pessoa'
import { permissoesPadrao } from '@/domain/permissoes'
import { logoVazia, type BaseDados, type PapelPessoa, type Pessoa } from '@/domain/tipos'

function ids(tipo: 'PF' | 'MEI' | 'EMPRESA', papeis: PapelPessoa[]) {
  return camposDoCadastro(tipo, papeis).map((campo) => campo.id)
}

describe('corretor e correspondente da Caixa', () => {
  it('corretor pede e-mail, CRECI e comissão; correspondente só e-mail', () => {
    expect(ids('PF', ['CORRETOR'])).toEqual(expect.arrayContaining(['email', 'creci', 'comissaoPercentual']))
    const correspondente = ids('PF', ['CORRESPONDENTE'])
    expect(correspondente).toContain('email')
    expect(correspondente).not.toContain('comissaoPercentual')
    expect(ids('PF', ['MATERIAL'])).not.toContain('email')
  })

  it('guarda a comissão e valida o e-mail e o percentual', () => {
    const base = { ...rascunhoVazio(), nome: 'Carlos Corretor', cpf: '390.533.447-05', papeis: ['CORRETOR' as PapelPessoa], contato: '(62) 99999-0000' }
    const ok = validarPessoa({ ...base, email: 'carlos@exemplo.com', creci: '12345', comissaoPercentual: '3,5' })
    expect(ok.ok).toBe(true)
    if (ok.ok) expect(ok.valor).toMatchObject({ email: 'carlos@exemplo.com', creci: '12345', comissaoPercentual: 3.5 })
    expect(validarPessoa({ ...base, email: 'sem-arroba' }).ok).toBe(false)
    expect(validarPessoa({ ...base, comissaoPercentual: '120' }).ok).toBe(false)
  })

  it('só o administrador geral define a comissão; o engenheiro não a altera', () => {
    const inicial = criarBaseInicial()
    const admin = inicial.usuarios.find((u) => u.administradorGeral)!
    const perfilEng = inicial.perfis.find((p) => p.codigo === 'engenheiro')!
    const eng = { ...admin, id: 'eng', administradorGeral: false, perfilId: perfilEng.id, obraIds: [] }
    const base = { ...inicial, usuarios: [...inicial.usuarios, eng] }
    const rascunho = { ...rascunhoVazio(), nome: 'Carlos Corretor', cpf: '390.533.447-05', papeis: ['CORRETOR' as PapelPessoa], contato: '(62) 99999-0000', comissaoPercentual: '3,5' }
    const criada = salvarPessoa(base, admin.id, null, rascunho, true, relogioReal())
    if (!criada.ok) throw new Error(criada.erro)
    const id = criada.base.pessoas[0]!.id
    expect(criada.base.pessoas[0]!.comissaoPercentual).toBe(3.5)
    const tentativa = salvarPessoa(criada.base, eng.id, id, { ...rascunho, comissaoPercentual: '10' }, true, relogioReal())
    expect(tentativa.ok).toBe(true)
    if (tentativa.ok) expect(tentativa.base.pessoas.find((p) => p.id === id)!.comissaoPercentual).toBe(3.5)
    const novaDoEng = salvarPessoa(base, eng.id, null, { ...rascunho, comissaoPercentual: '10' }, true, relogioReal())
    expect(novaDoEng.ok).toBe(true)
    if (novaDoEng.ok) expect(novaDoEng.base.pessoas[0]!.comissaoPercentual).toBeNull()
  })

  it('corretor e correspondente não se misturam com outros tipos', () => {
    expect(alternarPapel(['EMPREITEIRO'], 'CORRETOR')).toEqual(['CORRETOR'])
    expect(alternarPapel(['CORRETOR'], 'EMPREITEIRO')).toEqual(['EMPREITEIRO'])
    expect(alternarPapel(['CORRETOR'], 'CORRESPONDENTE')).toEqual(['CORRESPONDENTE'])
    expect(alternarPapel(['EMPREITEIRO'], 'PRESTADOR')).toEqual(['EMPREITEIRO', 'PRESTADOR'])
    expect(alternarPapel(['CORRETOR'], 'CORRETOR')).toEqual([])
    const misturado = validarPessoa({ ...rascunhoVazio(), nome: 'Carlos', cpf: '390.533.447-05', papeis: ['EMPREITEIRO', 'CORRETOR'] })
    expect(misturado.ok).toBe(false)
    if (!misturado.ok) expect(misturado.erros.papeis).toMatch(/não se misturam/)
  })

  it('imobiliária é pessoa jurídica e também pode ser corretor', () => {
    const r = validarPessoa({ ...rascunhoVazio(), tipoPessoa: 'EMPRESA', razaoSocial: 'Imob Ltda', nomeFantasia: 'Imob', cnpj: '11.222.333/0001-81', papeis: ['CORRETOR'] })
    expect(r.ok).toBe(true)
  })
})

describe('formulário adaptável de pessoa', () => {
  it('pessoa física pede nome e CPF e não pede dados de empresa', () => {
    const campos = ids('PF', ['MATERIAL'])
    expect(campos).toEqual(expect.arrayContaining(['nome', 'cpf', 'pix', 'banco', 'agencia', 'conta']))
    expect(campos).not.toEqual(expect.arrayContaining(['razaoSocial', 'nomeFantasia', 'cnpj', 'inscricao']))
    expect(camposDoCadastro('PF', ['EMPREITEIRO']).find((campo) => campo.id === 'usuarioId')).toBeUndefined()
  })

  it('MEI e empresa pedem razão social, nome fantasia, CNPJ e inscrição opcional', () => {
    for (const tipo of ['MEI', 'EMPRESA'] as const) {
      const campos = camposDoCadastro(tipo, ['PRESTADOR'])
      expect(campos.map((campo) => campo.id)).toEqual(expect.arrayContaining(['razaoSocial', 'nomeFantasia', 'cnpj', 'inscricao', 'pix', 'banco', 'agencia', 'conta']))
      expect(campos.find((campo) => campo.id === 'inscricao')?.obrigatorio).toBe(false)
      expect(campos.find((campo) => campo.id === 'cnpj')?.obrigatorio).toBe(true)
      expect(campos.map((campo) => campo.id)).not.toContain('cpf')
    }
  })

  it('Pix e dados bancários entram em qualquer papel e tipo', () => {
    for (const papel of ['MATERIAL', 'EMPREITEIRO', 'PRESTADOR', 'ENGENHEIRO', 'ENCARREGADO'] as const) {
      for (const tipo of ['PF', 'MEI', 'EMPRESA'] as const) {
        const campos = ids(tipo, [papel])
        expect(campos).toEqual(expect.arrayContaining(['pix', 'banco', 'agencia', 'conta']))
      }
    }
  })

  it('engenheiro e encarregado podem ter login, mas ele não é obrigatório, e a pessoa acumula papéis', () => {
    for (const papel of ['ENGENHEIRO', 'ENCARREGADO'] as const) {
      for (const tipo of ['PF', 'MEI', 'EMPRESA'] as const) {
        const campo = camposDoCadastro(tipo, [papel]).find((item) => item.id === 'usuarioId')
        expect(campo?.obrigatorio).toBe(false)
      }
    }
    const varios = validarPessoa({ ...rascunhoVazio(), nome: 'Ana Souza', cpf: '390.533.447-05', papeis: ['EMPREITEIRO', 'ENGENHEIRO'] })
    expect(varios.ok).toBe(true)
    if (varios.ok) expect(varios.valor.papeis).toEqual(['EMPREITEIRO', 'ENGENHEIRO'])
  })

  it('valida CPF, CNPJ e inscrição quando houver', () => {
    expect(cpfValido('390.533.447-05')).toBe(true)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cnpjValido('11.444.777/0001-61')).toBe(true)
    expect(cnpjValido('11.444.777/0001-62')).toBe(false)

    const pf = validarPessoa({ ...rascunhoVazio(), nome: 'Ana Souza', cpf: '390.533.447-05', pix: 'ana@pix' })
    expect(pf.ok).toBe(true)
    if (pf.ok) {
      expect(pf.valor.cpf).toBe('39053344705')
      expect(pf.valor.cnpj).toBe('')
      expect(pf.valor.pix).toBe('ana@pix')
    }

    const semCpf = validarPessoa({ ...rascunhoVazio(), nome: 'Ana Souza' })
    expect(semCpf.ok).toBe(false)

    const mei = validarPessoa({
      ...rascunhoVazio(),
      tipoPessoa: 'MEI',
      razaoSocial: 'Ana Souza MEI',
      nomeFantasia: 'Ana Obras',
      cnpj: '11.444.777/0001-61',
      inscricao: '',
      banco: 'Caixa',
    })
    expect(mei.ok).toBe(true)
    if (mei.ok) expect(mei.valor.nome).toBe('')

    const empresa = validarPessoa({
      ...rascunhoVazio(),
      papeis: ['ENGENHEIRO'],
      tipoPessoa: 'EMPRESA',
      razaoSocial: 'Silva Engenharia Ltda',
      nomeFantasia: 'Silva Engenharia',
      cnpj: '11.444.777/0001-61',
      usuarioId: null,
    })
    expect(empresa.ok).toBe(true)

    const empresaVinculada = validarPessoa({
      ...rascunhoVazio(),
      papeis: ['ENCARREGADO'],
      tipoPessoa: 'EMPRESA',
      razaoSocial: 'Almox Ltda',
      nomeFantasia: 'Almox',
      cnpj: '11.444.777/0001-61',
      inscricao: 'ISENTO',
      usuarioId: 'usuario-1',
    })
    expect(empresaVinculada.ok).toBe(true)
    if (empresaVinculada.ok) {
      expect(empresaVinculada.valor.inscricao).toBe('ISENTO')
      expect(nomeExibicaoPessoa(empresaVinculada.valor)).toBe('Almox')
      expect(dadosParaPagamento(empresaVinculada.valor).ok).toBe(false)
      expect(dadosParaPagamento({ ...empresaVinculada.valor, pix: 'almox@pix' }).ok).toBe(true)
    }
  })
})

function pessoaBase(id: string, nome: string, papeis: PapelPessoa[]): Pessoa {
  return {
    id,
    papeis,
    tipoPessoa: 'PF',
    nome,
    cpf: '52998224725',
    razaoSocial: '',
    nomeFantasia: '',
    cnpj: '',
    inscricao: '',
    contato: '',
    pix: '',
    banco: '',
    agencia: '',
    conta: '',
    servicosOuMateriais: '',
    emiteNf: false,
    usuarioId: null,
  }
}

function baseComParceiro(): BaseDados {
  return {
    versao: 1,
    perfis: [
      { id: 'p-admin', nome: 'Administrador geral', codigo: 'admin', sistema: true, acessoTotal: true, permissoes: permissoesPadrao('admin') },
      { id: 'p-eng', nome: 'Engenheiro de obras', codigo: 'engenheiro', sistema: true, acessoTotal: false, permissoes: permissoesPadrao('engenheiro') },
    ],
    usuarios: [
      { id: 'u-rafael', nome: 'Rafael Andrade', email: 'rafael@andrade-silva.local', senhaHash: 'x', perfilId: 'p-admin', ativo: true, administradorGeral: true, obraIds: [], fornecedorId: null, foto: null, apagarFoto: false, trocaSenhaObrigatoria: false, bloqueado: false, tentativasFalhas: 0, bloqueioAte: null, sessaoVersao: 0 },
    ],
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
    pessoas: [pessoaBase('parceiro-1', 'João Pereira', ['EMPREITEIRO']), pessoaBase('parceiro-2', 'Carla Dias', ['ENGENHEIRO'])],
    tiposDocumento: [],
    documentos: [],
    revisoes: [],
    revogacoesDocumento: [],
    overridesPermissao: [],
    logo: logoVazia(),
    eventosAcesso: [],
    recuperacoesEmail: [],
    configuracao: { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
  }
}

function entradaUsuario(perfilId: string, parceiroId: string | null): EntradaUsuario {
  return { nome: 'Ana Costa', email: 'ana.costa@andrade-silva.local', senha: 'canteiro-2026', perfilId, ativo: true, obraIds: [], parceiroId, overrides: [] }
}

describe('vínculo do usuário com o parceiro', () => {
  const relogio = { novoId: () => 'u-novo', agora: () => '2026-11-30T00:00:00.000Z' }

  it('grava o parceiro no usuário e o acesso no cadastro do parceiro', () => {
    const criado = criarUsuario(baseComParceiro(), 'u-rafael', entradaUsuario('p-eng', 'parceiro-1'), 'hash', relogio)
    expect(criado.ok).toBe(true)
    if (!criado.ok) return
    expect(criado.base.usuarios.find((item) => item.id === 'u-novo')?.fornecedorId).toBe('parceiro-1')
    expect(criado.base.pessoas.find((item) => item.id === 'parceiro-1')?.usuarioId).toBe('u-novo')
    const retirado = atualizarUsuario(criado.base, 'u-rafael', 'u-novo', entradaUsuario('p-eng', null), null, relogio)
    expect(retirado.ok).toBe(true)
    if (!retirado.ok) return
    expect(retirado.base.usuarios.find((item) => item.id === 'u-novo')?.fornecedorId).toBeNull()
    expect(retirado.base.pessoas.find((item) => item.id === 'parceiro-1')?.usuarioId).toBeNull()
  })

  it('exige o perfil correspondente quando o parceiro é engenheiro ou encarregado', () => {
    const negado = criarUsuario(baseComParceiro(), 'u-rafael', entradaUsuario('p-admin', 'parceiro-2'), 'hash', relogio)
    expect(negado.ok).toBe(false)
    const aceito = criarUsuario(baseComParceiro(), 'u-rafael', entradaUsuario('p-eng', 'parceiro-2'), 'hash', relogio)
    expect(aceito.ok).toBe(true)
    if (!aceito.ok) return
    expect(aceito.base.pessoas.find((item) => item.id === 'parceiro-2')?.usuarioId).toBe('u-novo')
  })
})

describe('máscaras de CPF, CNPJ e telefone', () => {
  it('preenche ponto e traço do CPF enquanto digita', () => {
    expect(formatarCpf('3905')).toBe('390.5')
    expect(formatarCpf('390533447')).toBe('390.533.447')
    expect(formatarCpf('39053344705')).toBe('390.533.447-05')
    expect(formatarCpf('390.533.447-05999')).toBe('390.533.447-05')
  })
  it('formata o CNPJ', () => {
    expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81')
  })
  it('formata celular e fixo com DDD', () => {
    expect(formatarTelefone('11')).toBe('(11')
    expect(formatarTelefone('1198765')).toBe('(11) 9876-5')
    expect(formatarTelefone('1132345678')).toBe('(11) 3234-5678')
    expect(formatarTelefone('11987654321')).toBe('(11) 98765-4321')
  })
  it('valida o telefone e aceita o campo vazio', () => {
    expect(telefoneValido('(11) 98765-4321')).toBe(true)
    expect(telefoneValido('(11) 3234-5678')).toBe(true)
    expect(telefoneValido('(11) 38765-4321')).toBe(false)
    expect(telefoneValido('12345')).toBe(false)
    const vazio = validarPessoa({ ...rascunhoVazio(), nome: 'Ana', cpf: '390.533.447-05', contato: '' })
    expect(vazio.ok).toBe(true)
    const ruim = validarPessoa({ ...rascunhoVazio(), nome: 'Ana', cpf: '390.533.447-05', contato: '123' })
    expect(ruim.ok).toBe(false)
  })
})
