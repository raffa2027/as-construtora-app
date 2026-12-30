import { avisosPadrao } from '@/domain/avisos'
import { describe, expect, it } from 'vitest'
import { criarUnidade, removerUnidade, relogioReal } from '@/domain/operacoes'
import { permissoesPadrao } from '@/domain/permissoes'
import { logoVazia, type BaseDados } from '@/domain/tipos'
import { entradaEstruturaVazia, lerEstrutura, opcoesDeAndar, semAcento } from '@/domain/estrutura'
import { agruparUnidades, criarLinhasEmBranco, decidirRemocao, indicesDuplicados } from '@/domain/unidades'
import type { EntradaUnidade } from '@/domain/operacoes'

function entrada(parcial: Partial<EntradaUnidade> = {}): EntradaUnidade {
  return {
    bloco: 'A',
    andar: '1º andar',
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
      estrutura: { blocos: ['A', 'B'], subsolos: 1, andares: 5, cobertura: true, andaresExtras: ['Mezanino'] },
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

describe('unidades nos dados da obra', () => {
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

  it('exige a área privativa da unidade', () => {
    const sem = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ area: '' }), relogioReal())
    expect(sem.ok).toBe(false)
    if (!sem.ok) expect(sem.erros?.area).toMatch(/área privativa/)
    expect(criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ area: '48' }), relogioReal()).ok).toBe(true)
  })

  it('grava a unidade na obra e recusa a repetição de bloco e número', () => {
    const relogio = relogioReal()
    const primeira = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ bloco: 'A', numero: '101' }), relogio)
    expect(primeira.ok).toBe(true)
    if (!primeira.ok) return
    expect(primeira.base.unidades[0]?.obraId).toBe('obra-1')
    expect(primeira.base.unidades[0]?.andar).toBe('1º andar')
    const repetida = criarUnidade(primeira.base, 'u-rafael', 'obra-1', entrada({ bloco: 'A', numero: '101', andar: '2º andar' }), relogio)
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
    expect(decidirRemocao([]).acao).toBe('excluir')
    const bloqueada = decidirRemocao(['venda'])
    expect(bloqueada.acao).toBe('bloquear')
  })
})

describe('estrutura do prédio e listas de escolha', () => {
  it('gera a lista de andares com subsolo, térreo, andares, cobertura e extras', () => {
    const lista = opcoesDeAndar({ blocos: [], subsolos: 2, andares: 3, cobertura: true, andaresExtras: ['Mezanino'] })
    expect(lista).toEqual(['Subsolo 2', 'Subsolo 1', 'Térreo', '1º andar', '2º andar', '3º andar', 'Cobertura', 'Mezanino'])
    expect(opcoesDeAndar(undefined)).toEqual(['Térreo'])
  })

  it('compara sem acento, sem maiúscula e sem espaço sobrando', () => {
    expect(semAcento('  TÉRREO ')).toBe(semAcento('terreo'))
  })

  it('grava o texto oficial mesmo que a pessoa escreva sem acento', () => {
    const gravada = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ andar: 'terreo', bloco: 'a' }), relogioReal())
    expect(gravada.ok).toBe(true)
    if (!gravada.ok) return
    expect(gravada.base.unidades[0]?.andar).toBe('Térreo')
    expect(gravada.base.unidades[0]?.bloco).toBe('A')
  })

  it('recusa andar e bloco fora da lista, e bloco ausente quando a obra tem blocos', () => {
    const andarRuim = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ andar: '9º andar' }), relogioReal())
    expect(andarRuim.ok).toBe(false)
    const blocoRuim = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ bloco: 'Z' }), relogioReal())
    expect(blocoRuim.ok).toBe(false)
    const semBloco = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ bloco: '' }), relogioReal())
    expect(semBloco.ok).toBe(false)
    if (!semBloco.ok) expect(semBloco.erros?.bloco).toBe('Escolha o bloco.')
  })

  it('aceita o andar extra cadastrado à mão', () => {
    const extra = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ andar: 'mezanino' }), relogioReal())
    expect(extra.ok).toBe(true)
    if (extra.ok) expect(extra.base.unidades[0]?.andar).toBe('Mezanino')
  })

  it('considera repetida a unidade que só difere por acento ou caixa', () => {
    const relogio = relogioReal()
    const primeira = criarUnidade(base(), 'u-rafael', 'obra-1', entrada({ bloco: 'A', numero: '10A' }), relogio)
    expect(primeira.ok).toBe(true)
    if (!primeira.ok) return
    const repetida = criarUnidade(primeira.base, 'u-rafael', 'obra-1', entrada({ bloco: 'a', numero: '10a' }), relogio)
    expect(repetida.ok).toBe(false)
  })

  it('valida os números e os nomes repetidos da estrutura', () => {
    expect(lerEstrutura({ ...entradaEstruturaVazia(), andares: '12' }).ok).toBe(true)
    expect(lerEstrutura({ ...entradaEstruturaVazia(), andares: 'doze' }).ok).toBe(false)
    expect(lerEstrutura({ ...entradaEstruturaVazia(), blocos: ['A', 'a'] }).ok).toBe(false)
    expect(lerEstrutura({ ...entradaEstruturaVazia(), andaresExtras: ['Terreo'] }).ok).toBe(false)
    expect(lerEstrutura({ ...entradaEstruturaVazia(), subsolos: '11' }).ok).toBe(false)
  })
})

describe('lista de unidades', () => {
  const unidades = [
    { numero: '201', bloco: '', andar: '2º andar' },
    { numero: '102', bloco: '', andar: '1º andar' },
    { numero: '101', bloco: '', andar: '1º andar' },
  ]

  it('agrupa por andar na ordem do prédio e filtra pelo número', () => {
    const grupos = agruparUnidades(unidades, [], ['1º andar', '2º andar'], '')
    expect(grupos.map((grupo) => grupo.titulo)).toEqual(['1º andar', '2º andar'])
    expect(grupos[0]?.unidades.map((unidade) => unidade.numero)).toEqual(['101', '102'])
    expect(agruparUnidades(unidades, [], [], '201')).toHaveLength(1)
  })
})
