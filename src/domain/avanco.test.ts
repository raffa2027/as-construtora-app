import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { avancoPrevisto, inicioDaSemana, lancamentosDaObra, percentuaisIniciais, prazoDaEtapa, salvarAvanco, semanasAbertas, semanasParaConsulta, situacaoDaSemana, type EntradaAvanco } from '@/domain/avanco'
import { estruturaVazia } from '@/domain/estrutura'
import { relogioReal } from '@/domain/operacoes'
import type { BaseDados, Etapa } from '@/domain/tipos'

const relogio = relogioReal()
// 2026-12-04 é sexta-feira.
const SEXTA = '2026-12-04'
const SEMANA = '2026-11-30'

function cenario(): { base: BaseDados; admin: string } {
  const inicial = criarBaseInicial()
  const etapa = (id: string, peso: number): Etapa => ({ id, obraId: 'obra-1', nome: id, bloco: '', ordem: 1, peso, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null })
  return {
    admin: inicial.usuarios.find((usuario) => usuario.administradorGeral)!.id,
    base: {
      ...inicial,
      obras: [{
        id: 'obra-1', nome: 'Obra', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO', inicio: null,
        previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
        areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [],
        estrutura: estruturaVazia(),
      }],
      etapas: [etapa('a', 40), etapa('b', 60)],
    },
  }
}

function entrada(percentuais: Record<string, number>, parcial: Partial<EntradaAvanco> = {}): EntradaAvanco {
  return { semana: SEMANA, percentuais, observacao: '', justificativa: '', ...parcial }
}

describe('avanço semanal', () => {
  it('a semana começa na segunda', () => {
    expect(inicioDaSemana(SEXTA)).toBe(SEMANA)
    expect(inicioDaSemana('2026-12-06')).toBe(SEMANA)
    expect(inicioDaSemana('2026-12-07')).toBe('2026-12-07')
  })

  it('calcula pelo peso, conclui a etapa em 100% e guarda um lançamento por semana', () => {
    const { base, admin } = cenario()
    const primeiro = salvarAvanco(base, admin, 'obra-1', entrada({ a: 100, b: 50 }), SEXTA, relogio)
    if (!primeiro.ok) throw new Error(primeiro.erro)
    expect(primeiro.base.avancos[0]?.total).toBe(70)
    expect(primeiro.base.etapas.find((item) => item.id === 'a')?.dataConclusao).toBe(SEXTA)
    const corrigido = salvarAvanco(primeiro.base, admin, 'obra-1', entrada({ a: 100, b: 60 }), SEXTA, relogio)
    if (!corrigido.ok) throw new Error(corrigido.erro)
    expect(lancamentosDaObra(corrigido.base, 'obra-1')).toHaveLength(1)
    expect(corrigido.base.avancos[0]?.total).toBe(76)
  })

  it('redução em relação à semana anterior exige justificativa', () => {
    const { base, admin } = cenario()
    const primeiro = salvarAvanco(base, admin, 'obra-1', entrada({ a: 100, b: 50 }), SEXTA, relogio)
    if (!primeiro.ok) throw new Error(primeiro.erro)
    const proxima = { semana: '2026-12-07' }
    expect(salvarAvanco(primeiro.base, admin, 'obra-1', entrada({ a: 80, b: 50 }, proxima), '2026-12-11', relogio).ok).toBe(false)
    const justificado = salvarAvanco(primeiro.base, admin, 'obra-1', entrada({ a: 80, b: 50 }, { ...proxima, justificativa: 'Retrabalho' }), '2026-12-11', relogio)
    if (!justificado.ok) throw new Error(justificado.erro)
    expect(justificado.base.etapas.find((item) => item.id === 'a')?.dataConclusao).toBeNull()
  })

  it('aceita a semana anterior com atraso, e não as mais antigas', () => {
    const { base, admin } = cenario()
    expect(semanasAbertas(base, 'obra-1', '2026-12-08')).toEqual(['2026-12-07', SEMANA])
    const atrasado = salvarAvanco(base, admin, 'obra-1', entrada({ a: 10 }), '2026-12-08', relogio)
    if (!atrasado.ok) throw new Error(atrasado.erro)
    expect(atrasado.base.avancos[0]?.comAtraso).toBe(true)
    expect(salvarAvanco(base, admin, 'obra-1', entrada({ a: 10 }, { semana: '2026-11-16' }), '2026-12-08', relogio).ok).toBe(false)
  })

  it('etapa concluída pelo cronograma nesta semana abre em 100% e não é reaberta', () => {
    const { base } = cenario()
    const concluida = { ...base, etapas: base.etapas.map((item) => (item.id === 'a' ? { ...item, dataConclusao: '2026-12-02' } : item)) }
    expect(percentuaisIniciais(concluida, 'obra-1', SEMANA)).toEqual({ a: 100, b: 0 })
  })

  it('depois de lançar esta semana, a anterior continua visível e pode ser completada', () => {
    const { base, admin } = cenario()
    const atual = salvarAvanco(base, admin, 'obra-1', entrada({ a: 50 }), SEXTA, relogio)
    if (!atual.ok) throw new Error(atual.erro)
    const anterior = '2026-11-23'
    expect(semanasParaConsulta(atual.base, 'obra-1', SEXTA)).toEqual([anterior, SEMANA])
    expect(semanasAbertas(atual.base, 'obra-1', SEXTA)).toEqual([SEMANA, anterior])
    expect(salvarAvanco(atual.base, admin, 'obra-1', entrada({ a: 80 }, { semana: anterior }), SEXTA, relogio).ok).toBe(false)
    const completada = salvarAvanco(atual.base, admin, 'obra-1', entrada({ a: 30 }, { semana: anterior }), SEXTA, relogio)
    if (!completada.ok) throw new Error(completada.erro)
    expect(lancamentosDaObra(completada.base, 'obra-1')).toHaveLength(2)
  })

  it('diz quantos dias faltam ou passaram da previsão da etapa', () => {
    expect(prazoDaEtapa('2026-12-16', false, SEXTA).texto).toBe('Faltam 12 dias')
    expect(prazoDaEtapa('2026-12-05', false, SEXTA).texto).toBe('Falta 1 dia')
    expect(prazoDaEtapa('2026-12-01', false, SEXTA)).toMatchObject({ texto: 'Atrasada 3 dias', atrasada: true })
    expect(prazoDaEtapa(null, false, SEXTA).texto).toBe('Sem previsão')
    expect(prazoDaEtapa('2026-12-01', true, SEXTA).atrasada).toBe(false)
  })

  it('a pendência aparece depois da sexta e some com o lançamento', () => {
    const { base, admin } = cenario()
    const obra = base.obras[0]!
    expect(situacaoDaSemana(base, obra, '2026-12-02')).toBe('aguardando')
    expect(situacaoDaSemana(base, obra, SEXTA)).toBe('hoje')
    expect(situacaoDaSemana(base, obra, '2026-12-05')).toBe('pendente')
    const lancado = salvarAvanco(base, admin, 'obra-1', entrada({}), SEXTA, relogio)
    if (!lancado.ok) throw new Error(lancado.erro)
    expect(situacaoDaSemana(lancado.base, obra, '2026-12-05')).toBe('lancado')
    expect(situacaoDaSemana(lancado.base, obra, '2026-12-16')).toBe('pendente')
  })

  it('o previsto segue as datas e fica sem valor quando falta previsão', () => {
    const etapas = [{ peso: 100, inicio: '2026-12-01', previsaoTermino: '2026-12-11' }]
    expect(avancoPrevisto(etapas, '2026-12-06')).toBe(50)
    expect(avancoPrevisto(etapas, '2026-12-20')).toBe(100)
    expect(avancoPrevisto([{ peso: 100, inicio: null, previsaoTermino: null }], SEXTA)).toBeNull()
  })
})
