import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import {
  confirmarPesos,
  criarEtapasDoModelo,
  dividirIgualmente,
  etapasDaObra,
  moverEtapa,
  removerEtapa,
  salvarEtapa,
  salvarPesos,
  situacaoEtapa,
  somaDosPesos,
  sugerirPesos,
  type EntradaEtapa,
} from '@/domain/etapas'
import { estruturaVazia } from '@/domain/estrutura'
import { definirAtivo, relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import type { BaseDados } from '@/domain/tipos'

const relogio = relogioReal()

function baseComObra(): { base: BaseDados; admin: string } {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((usuario) => usuario.administradorGeral)!.id
  const base: BaseDados = {
    ...inicial,
    obras: [{
      id: 'obra-1', nome: 'Obra', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO', inicio: null,
      previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
      areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [],
      estrutura: estruturaVazia(),
    }],
  }
  return { base, admin }
}

function entrada(parcial: Partial<EntradaEtapa> = {}): EntradaEtapa {
  return { nome: 'Muro', bloco: '', peso: '', inicio: '', previsaoTermino: '', dataConclusao: '', responsavelId: null, ...parcial }
}

function comModelo() {
  const { base, admin } = baseComObra()
  const resultado = criarEtapasDoModelo(base, admin, 'obra-1', relogio)
  if (!resultado.ok) throw new Error(resultado.erro)
  return { base: resultado.base, admin }
}

describe('etapas da obra', () => {
  it('o modelo cria dez etapas em ordem e sem peso', () => {
    const { base } = comModelo()
    const etapas = etapasDaObra(base, 'obra-1')
    expect(etapas).toHaveLength(10)
    expect(etapas[0]?.nome).toBe('Serviços preliminares')
    expect(etapas.every((etapa) => etapa.peso === null)).toBe(true)
  })

  it('cria, altera, reordena e exclui etapa', () => {
    const { base, admin } = comModelo()
    const criada = salvarEtapa(base, admin, 'obra-1', null, entrada(), relogio)
    if (!criada.ok) throw new Error(criada.erro)
    const alterada = salvarEtapa(criada.base, admin, 'obra-1', criada.id!, entrada({ nome: 'Muro de arrimo' }), relogio)
    if (!alterada.ok) throw new Error(alterada.erro)
    const movida = moverEtapa(alterada.base, admin, criada.id!, -1)
    if (!movida.ok) throw new Error(movida.erro)
    expect(etapasDaObra(movida.base, 'obra-1')[9]?.nome).toBe('Muro de arrimo')
    const removida = removerEtapa(movida.base, admin, criada.id!)
    if (!removida.ok) throw new Error(removida.erro)
    expect(etapasDaObra(removida.base, 'obra-1').map((etapa) => etapa.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('recusa nome repetido, mesmo sem acento, e datas invertidas', () => {
    const { base, admin } = comModelo()
    expect(salvarEtapa(base, admin, 'obra-1', null, entrada({ nome: 'fundacao' }), relogio).ok).toBe(false)
    expect(salvarEtapa(base, admin, 'obra-1', null, entrada({ inicio: '10/03/2027', previsaoTermino: '01/03/2027' }), relogio).ok).toBe(false)
  })

  it('o bloco é opcional e só aceita um bloco da obra', () => {
    const { base, admin } = comModelo()
    const comBlocos = { ...base, obras: base.obras.map((obra) => ({ ...obra, estrutura: { ...obra.estrutura, blocos: ['A', 'B'] } })) }
    expect(salvarEtapa(comBlocos, admin, 'obra-1', null, entrada({ nome: 'Estrutura', bloco: 'B' }), relogio).ok).toBe(true)
    expect(salvarEtapa(comBlocos, admin, 'obra-1', null, entrada({ bloco: 'Z' }), relogio).ok).toBe(false)
  })

  it('divide 100% sem sobrar centésimo', () => {
    expect(somaDosPesos(dividirIgualmente(3))).toBe(100)
    expect(somaDosPesos(dividirIgualmente(7))).toBe(100)
  })

  it('os pesos sugeridos do modelo somam 100%, também com etapa repetida em blocos', () => {
    const etapas = etapasDaObra(comModelo().base, 'obra-1')
    expect(somaDosPesos(Object.values(sugerirPesos(etapas)))).toBe(100)
    const comBlocos = [...etapas, { id: 'e-b', nome: 'Estrutura' }, { id: 'e-c', nome: 'estrutura' }, { id: 'e-x', nome: 'Muro' }]
    const sugestoes = sugerirPesos(comBlocos)
    expect(somaDosPesos(Object.values(sugestoes))).toBe(100)
    expect(sugestoes['e-x']).toBeUndefined()
  })

  it('só confirma com 100% e a confirmação cai quando a soma muda', () => {
    const { base, admin } = comModelo()
    expect(confirmarPesos(base, admin, 'obra-1', relogio).ok).toBe(false)
    const pesos = Object.fromEntries(etapasDaObra(base, 'obra-1').map((etapa) => [etapa.id, '10,00']))
    const salvos = salvarPesos(base, admin, 'obra-1', pesos)
    if (!salvos.ok) throw new Error(salvos.erro)
    const confirmados = confirmarPesos(salvos.base, admin, 'obra-1', relogio)
    if (!confirmados.ok) throw new Error(confirmados.erro)
    expect(confirmados.base.obras[0]?.dataPesosDefinidos).toBeTruthy()
    const mudou = salvarPesos(confirmados.base, admin, 'obra-1', { [etapasDaObra(base, 'obra-1')[0]!.id]: '5,00' })
    if (!mudou.ok) throw new Error(mudou.erro)
    expect(mudou.base.obras[0]?.dataPesosDefinidos).toBeNull()
  })

  it('o engenheiro só confirma os pesos quando recebe a permissão', () => {
    const { base } = comModelo()
    const perfil = base.perfis.find((item) => item.codigo === 'engenheiro')!
    const engenheiro = { ...base.usuarios[0]!, id: 'u-eng', email: 'eng@teste.local', perfilId: perfil.id, administradorGeral: false, ativo: true, bloqueado: false, obraIds: ['obra-1'] }
    const pesos = Object.fromEntries(etapasDaObra(base, 'obra-1').map((etapa) => [etapa.id, 10]))
    const comEngenheiro: BaseDados = {
      ...base,
      usuarios: [...base.usuarios, engenheiro],
      obras: base.obras.map((obra) => ({ ...obra, engenheiroId: 'u-eng' })),
      etapas: base.etapas.map((etapa) => ({ ...etapa, peso: pesos[etapa.id]! })),
    }
    expect(confirmarPesos(comEngenheiro, 'u-eng', 'obra-1', relogio).ok).toBe(false)
    const liberado: BaseDados = { ...comEngenheiro, overridesPermissao: [{ id: 'o-1', usuarioId: 'u-eng', modulo: 'etapas', acao: 'aprovar', efeito: 'conceder' }] }
    expect(confirmarPesos(liberado, 'u-eng', 'obra-1', relogio).ok).toBe(true)
  })

  it('o engenheiro escolhido na obra passa a vê-la, mesmo fora da equipe', () => {
    const { base } = baseComObra()
    const perfil = base.perfis.find((item) => item.codigo === 'engenheiro')!
    const usuario = { ...base.usuarios[0]!, id: 'u-eng', perfilId: perfil.id, administradorGeral: false, ativo: true, bloqueado: false, obraIds: [] }
    const pessoa = { id: 'p-eng', usuarioId: 'u-eng' } as BaseDados['pessoas'][number]
    const vinculada: BaseDados = { ...base, pessoas: [pessoa], obras: base.obras.map((obra) => ({ ...obra, engenheiroId: 'p-eng' })) }
    expect(obrasVisiveis(base, usuario, perfil)).toHaveLength(0)
    expect(obrasVisiveis(vinculada, usuario, perfil)).toHaveLength(1)
  })

  it('só ativa ou inativa usuário quem tem a permissão no perfil', () => {
    const { base, admin } = baseComObra()
    const perfil = base.perfis.find((item) => item.codigo === 'engenheiro')!
    const modelo = { ...base.usuarios[0]!, perfilId: perfil.id, administradorGeral: false, ativo: true, bloqueado: false, obraIds: [] }
    const comDois: BaseDados = { ...base, usuarios: [...base.usuarios, { ...modelo, id: 'u-a' }, { ...modelo, id: 'u-b' }] }
    expect(definirAtivo(comDois, 'u-a', 'u-b', false).ok).toBe(false)
    const liberado: BaseDados = {
      ...comDois,
      perfis: comDois.perfis.map((item) => (item.id === perfil.id ? { ...item, permissoes: { ...item.permissoes, usuarios: { ver: true, lancar: false, aprovar: true, excluir: false } } } : item)),
    }
    expect(definirAtivo(liberado, 'u-a', 'u-b', false).ok).toBe(true)
    expect(definirAtivo(liberado, 'u-a', 'u-a', false).ok).toBe(false)
    expect(definirAtivo(liberado, 'u-a', admin, false).ok).toBe(false)
  })

  it('aponta etapa atrasada e concluída com atraso', () => {
    expect(situacaoEtapa({ inicio: '2026-01-01', previsaoTermino: '2026-02-01', dataConclusao: null }, '2026-03-01')).toBe('atrasada')
    expect(situacaoEtapa({ inicio: null, previsaoTermino: '2026-02-01', dataConclusao: '2026-02-10' }, '2026-03-01')).toBe('concluida-com-atraso')
    expect(situacaoEtapa({ inicio: '2026-02-01', previsaoTermino: '2026-04-01', dataConclusao: null }, '2026-03-01')).toBe('em-andamento')
  })
})
