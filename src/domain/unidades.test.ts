import { describe, expect, it } from 'vitest'
import { atualizarUnidade, criarUnidade, removerUnidade, relogioReal } from '@/domain/operacoes'
import { permissoesPadrao } from '@/domain/permissoes'
import { logoVazia, type BaseDados } from '@/domain/tipos'
import { criarLinhasEmBranco, decidirRemocao, indicesDuplicados } from '@/domain/unidades'
import type { EntradaUnidade } from '@/domain/operacoes'

function entrada(parcial: Partial<EntradaUnidade> = {}): EntradaUnidade {
  return {
    bloco: '',
    andar: '1',
    numero: '101',
    caracteristicas: '2 quartos',
    area: '48',
    valorPedido: '',
    dataDisponibilidade: '',
    valoresCampos: [],
    ...parcial,
  }
}

function base(): BaseDados {
  return {
    versao: 1,
    perfis: [
      { id: 'p-admin', nome: 'Administrador geral', codigo: 'admin', sistema: true, acessoTotal: true, permissoes: permissoesPadrao('admin') },
    ],
    usuarios: [
      { id: 'u-rafael', nome: 'Rafael Andrade', email: 'rafael@andrade-silva.local', senhaHash: 'x', perfilId: 'p-admin', ativo: true, administradorGeral: true, obraIds: [], fornecedorId: null, foto: null, apagarFoto: false, trocaSenhaObrigatoria: false, bloqueado: false, tentativasFalhas: 0, bloqueioAte: null, sessaoVersao: 0 },
    ],
    obras: [{
      id: 'obra-1', nome: 'Obra', endereco: '', cidade: '', uf: '', status: 'EM PLANEJAMENTO', inicio: null,
      previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
      areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [{ id: 'vaga', nome: 'Vaga' }],
    }],
    unidades: [],
    alteracoesUnidade: [],
    pessoas: [],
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

describe('unidades na ficha da obra', () => {
  it('a quantidade abre linhas em branco, sem numerar o apartamento', () => {
    const linhas = criarLinhasEmBranco(3, [{ id: 'vaga' }])
    expect(linhas).toHaveLength(3)
    expect(linhas.every((linha) => linha.numero === '' && linha.bloco === '' && linha.andar === '')).toBe(true)
    expect(linhas[0]?.valoresCampos).toEqual([{ campoId: 'vaga', valor: '' }])
  })

  it('bloqueia só as linhas com bloco e número repetidos', () => {
    const linhas = [
      { bloco: 'A', numero: '101' },
      { bloco: 'B', numero: '101' },
      { bloco: 'A', numero: '101' },
      { bloco: '', numero: '' },
    ]
    expect(indicesDuplicados(linhas)).toEqual([0, 2])
  })

  it('grava a unidade na obra e recusa a repetição de bloco e número', () => {
    const relogio = relogioReal()
    const primeira = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ bloco: 'A', numero: '101' }), relogio)
    expect(primeira.ok).toBe(true)
    if (!primeira.ok) return
    expect(primeira.base.unidades[0]?.obraId).toBe('obra-1')
    expect(primeira.base.unidades[0]?.andar).toBe('1')
    const repetida = criarUnidade(primeira.base, 'u-rafael', 'obra-1', entrada({ bloco: 'A', numero: '101', andar: '2' }), relogio)
    expect(repetida.ok).toBe(false)
    const outroBloco = criarUnidade(primeira.base, 'u-rafael', 'obra-1', entrada({ bloco: 'B', numero: '101' }), relogio)
    expect(outroBloco.ok).toBe(true)
  })

  it('não remove nem desativa unidade, e incluir outra continua permitido', () => {
    const relogio = relogioReal()
    const criada = criarUnidade(base(), 'u-rafael', 'obra-1', entrada(), relogio)
    expect(criada.ok).toBe(true)
    if (!criada.ok || !criada.id) return
    const recusa = removerUnidade(criada.base, 'u-rafael', criada.id)
    expect(recusa.ok).toBe(false)
    if (recusa.ok) return
    expect(recusa.erro).toBe('Unidade não pode ser removida nem desativada. Corrija o cadastro se houver erro.')
    expect(decidirRemocao().acao).toBe('bloquear')
    expect(criada.base.unidades).toHaveLength(1)
    const outra = criarUnidade(criada.base, 'u-rafael', 'obra-1', entrada({ bloco: 'B', numero: '202' }), relogio)
    expect(outra.ok).toBe(true)
    if (outra.ok) expect(outra.base.unidades).toHaveLength(2)
  })

  it('grava o histórico da edição e só o administrador inclui unidade depois', () => {
    const relogio = { novoId: (() => { let n = 0; return () => `id-${++n}` })(), agora: () => '2026-11-30T02:10:00.000Z' }
    const dados = base()
    const perfilCadastro = {
      id: 'p-cadastro',
      nome: 'Cadastro',
      codigo: null,
      sistema: false,
      acessoTotal: false,
      permissoes: permissoesPadrao('engenheiro'),
    }
    perfilCadastro.permissoes.unidades.lancar = true
    const comCadastro: BaseDados = {
      ...dados,
      perfis: [...dados.perfis, perfilCadastro],
      usuarios: [
        ...dados.usuarios,
        { id: 'u-cadastro', nome: 'Lia Campos', email: 'lia@andrade-silva.local', senhaHash: 'x', perfilId: 'p-cadastro', ativo: true, administradorGeral: false, obraIds: ['obra-1'], fornecedorId: null, foto: null, apagarFoto: false, trocaSenhaObrigatoria: false, bloqueado: false, tentativasFalhas: 0, bloqueioAte: null, sessaoVersao: 0 },
      ],
    }
    const abertura = criarUnidade(comCadastro, 'u-cadastro', 'obra-1', entrada({ bloco: 'A', valoresCampos: [{ campoId: 'vaga', valor: '' }] }), relogio, true)
    expect(abertura.ok).toBe(true)
    if (!abertura.ok || !abertura.id) return
    expect(criarUnidade(abertura.base, 'u-cadastro', 'obra-1', entrada({ bloco: 'B', numero: '202' }), relogio).ok).toBe(false)
    expect(criarUnidade(abertura.base, 'u-rafael', 'obra-1', entrada({ bloco: 'B', numero: '202' }), relogio).ok).toBe(true)
    const editada = atualizarUnidade(abertura.base, 'u-cadastro', abertura.id, entrada({
      bloco: 'A', andar: '2', caracteristicas: '3 quartos', area: '52', valoresCampos: [{ campoId: 'vaga', valor: '1' }],
    }), relogio)
    expect(editada.ok).toBe(true)
    if (!editada.ok) return
    expect(editada.base.alteracoesUnidade.map((item) => item.campo)).toEqual(['Andar', 'Características', 'Área (m²)', 'Vaga'])
    expect(editada.base.alteracoesUnidade[0]).toMatchObject({ autorNome: 'Lia Campos', quando: '2026-11-30T02:10:00.000Z' })
    expect(editada.base.alteracoesUnidade.find((item) => item.campo === 'Área (m²)')).toMatchObject({ antes: '48,00', depois: '52,00' })
  })
})
