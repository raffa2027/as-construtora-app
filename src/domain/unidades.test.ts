import { describe, expect, it } from 'vitest'
import { criarUnidade, removerUnidade, relogioReal } from '@/domain/operacoes'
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

  it('exclui a unidade enquanto não houver venda e bloqueia quando houver', () => {
    const relogio = relogioReal()
    const criada = criarUnidade(base(), 'u-rafael', 'obra-1', entrada(), relogio)
    expect(criada.ok).toBe(true)
    if (!criada.ok || !criada.id) return
    const outra = criarUnidade(criada.base, 'u-rafael', 'obra-1', entrada({ bloco: 'B', numero: '202' }), relogio)
    expect(outra.ok).toBe(true)
    if (!outra.ok) return
    expect(outra.base.unidades).toHaveLength(2)
    const excluida = removerUnidade(outra.base, 'u-rafael', criada.id)
    expect(excluida.ok).toBe(true)
    if (!excluida.ok) return
    expect(excluida.base.unidades).toHaveLength(1)
    expect(excluida.base.unidades[0]?.numero).toBe('202')
    expect(removerUnidade(excluida.base, 'u-rafael', 'nao-existe').ok).toBe(false)
    expect(decidirRemocao(false).acao).toBe('excluir')
    const bloqueada = decidirRemocao(true)
    expect(bloqueada.acao).toBe('bloquear')
  })
})
