import { describe, expect, it } from 'vitest'
import { marcarVigente, rotuloRevisao, validarAntecedencia, validarValidade } from '@/domain/documentos'
import { atualizarObra, criarDocumento, criarObra, novaRevisao, salvarTipoDocumento, type EntradaObra } from '@/domain/operacoes'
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
      areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [],
    }],
    unidades: [],
    alteracoesUnidade: [],
    pessoas: [],
    tiposDocumento: [
      { id: 'licenca', ambito: 'OBRA', nome: 'Licença', temValidade: true, antecedenciaDias: 120, exigidoNaVenda: false, ativo: true },
      { id: 'projeto', ambito: 'OBRA', nome: 'Projeto', temValidade: false, antecedenciaDias: null, exigidoNaVenda: false, ativo: true },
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

  it('Exigido na venda começa desligado, fica gravado no tipo e não bloqueia o documento', () => {
    const base = dados()
    const desligado = salvarTipoDocumento(base, 'u-rafael', null, {
      nome: 'Contrato', ambito: 'OBRA', temValidade: false, antecedencia: '', exigidoNaVenda: false, ativo: true,
    }, relogio)
    expect(desligado.ok).toBe(true)
    if (!desligado.ok || !desligado.id) return
    expect(desligado.base.tiposDocumento.find((tipo) => tipo.id === desligado.id)?.exigidoNaVenda).toBe(false)

    const ligado = salvarTipoDocumento(desligado.base, 'u-rafael', desligado.id, {
      nome: 'Contrato', ambito: 'OBRA', temValidade: false, antecedencia: '', exigidoNaVenda: true, ativo: true,
    }, relogio)
    expect(ligado.ok).toBe(true)
    if (!ligado.ok) return
    expect(ligado.base.tiposDocumento.find((tipo) => tipo.id === desligado.id)?.exigidoNaVenda).toBe(true)

    const documento = criarDocumento(ligado.base, 'u-eng', {
      ambito: 'OBRA', obraId: 'obra-1', tipoDocumentoId: desligado.id, titulo: 'Contrato da unidade', validade: '', arquivo,
    }, relogio)
    expect(documento.ok).toBe(true)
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
