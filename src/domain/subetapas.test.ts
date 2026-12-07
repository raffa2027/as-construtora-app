import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { inicioDaSemana, percentuaisAnteriores, percentuaisIniciais, salvarAvanco } from '@/domain/avanco'
import { criarObrasDeTeste } from '@/domain/dadosDeTeste'
import { concluirObra, etapasPendentes, textoEtapasPendentes } from '@/domain/encerramento'
import { etapasDaObra, salvarEtapa, salvarPesos } from '@/domain/etapas'
import { relogioReal } from '@/domain/operacoes'
import { adicionarSubetapa, adicionarSubetapasSugeridas, percentualDaEtapa, removerSubetapa, subetapasDaEtapa, SUBETAPAS_FUNDACAO } from '@/domain/subetapas'
import type { BaseDados } from '@/domain/tipos'

const HOJE = '2026-12-04'
const relogio = relogioReal()

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((item) => item.administradorGeral)!.id
  const criado = criarObrasDeTeste(inicial, admin, HOJE, relogio)
  if (!criado.ok) throw new Error(criado.erro)
  const obra = criado.base.obras[1]!
  return { base: criado.base, admin, obraId: obra.id }
}

function comSubetapas(base: BaseDados, admin: string, etapaId: string, nomes: string[]): BaseDados {
  let atual = base
  for (const nome of nomes) {
    const resultado = adicionarSubetapa(atual, admin, etapaId, nome, relogio)
    if (!resultado.ok) throw new Error(resultado.erro)
    atual = resultado.base
  }
  return atual
}

describe('sub-etapas', () => {
  it('calcula a etapa pela média e só chega a 100 com todas em 100', () => {
    const subs = [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }, { id: 'c', nome: 'C' }]
    expect(percentualDaEtapa(subs, { a: 100, b: 100, c: 100 })).toBe(100)
    expect(percentualDaEtapa(subs, { a: 100, b: 100, c: 98 })).toBe(99)
    expect(percentualDaEtapa(subs, { a: 100, b: 50, c: 0 })).toBe(50)
    expect(percentualDaEtapa(subs, { a: 1, b: 0, c: 0 })).toBe(1)
  })

  it('inclui, recusa repetida e exclui sub-etapa', () => {
    const { base, admin, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[1]!
    const com = comSubetapas(base, admin, etapa.id, ['Furar o tubulão', 'Armação'])
    expect(subetapasDaEtapa(com.etapas.find((item) => item.id === etapa.id)!)).toHaveLength(2)
    expect(adicionarSubetapa(com, admin, etapa.id, 'armacao', relogio).ok).toBe(false)
    const sub = subetapasDaEtapa(com.etapas.find((item) => item.id === etapa.id)!)[0]!
    const sem = removerSubetapa(com, admin, etapa.id, sub.id)
    if (!sem.ok) throw new Error(sem.erro)
    expect(subetapasDaEtapa(sem.base.etapas.find((item) => item.id === etapa.id)!)).toHaveLength(1)
  })

  it('a sugestão da fundação cria as seis sub-etapas, sem repetir', () => {
    const { base, admin, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[1]!
    const um = adicionarSubetapasSugeridas(base, admin, etapa.id, SUBETAPAS_FUNDACAO, relogio)
    if (!um.ok) throw new Error(um.erro)
    const dois = adicionarSubetapasSugeridas(um.base, admin, etapa.id, SUBETAPAS_FUNDACAO, relogio)
    if (!dois.ok) throw new Error(dois.erro)
    expect(subetapasDaEtapa(dois.base.etapas.find((item) => item.id === etapa.id)!)).toHaveLength(6)
  })

  it('o percentual da etapa vem das sub-etapas, e a obra só conclui com todas em 100', () => {
    const { base, admin, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[1]!
    const com = comSubetapas(base, admin, etapa.id, ['Furar', 'Armar', 'Concretar'])
    const [a, b, c] = subetapasDaEtapa(com.etapas.find((item) => item.id === etapa.id)!)
    // Etapa que já estava em 100: as sub-etapas herdam 100 e a obra continua pronta.
    expect(percentuaisAnteriores(com, obraId, '9999-12-31')[etapa.id]).toBe(100)
    const semana = inicioDaSemana(HOJE)
    const parcial = salvarAvanco(com, admin, obraId, { semana, percentuais: { ...percentuaisIniciais(com, obraId, semana), [a!.id]: 100, [b!.id]: 100, [c!.id]: 40 }, observacao: '', justificativa: 'Revisão da concretagem.' }, HOJE, relogio)
    if (!parcial.ok) throw new Error(parcial.erro)
    expect(percentuaisAnteriores(parcial.base, obraId, '9999-12-31')[etapa.id]).toBe(80)
    expect(concluirObra(parcial.base, admin, obraId, HOJE).ok).toBe(false)
    expect(textoEtapasPendentes(etapasPendentes(parcial.base, obraId))).toContain('faltam: Concretar 40%')
    const completo = salvarAvanco(parcial.base, admin, obraId, { semana, percentuais: { ...percentuaisIniciais(parcial.base, obraId, semana), [c!.id]: 100 }, observacao: '', justificativa: '' }, HOJE, relogio)
    if (!completo.ok) throw new Error(completo.erro)
    const fim = concluirObra(completo.base, admin, obraId, HOJE)
    expect(fim.ok ? 'ok' : fim.erro).toBe('ok')
  })

  it('só quem pode alterar etapas mexe nas sub-etapas', () => {
    const { base, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[0]!
    expect(adicionarSubetapa(base, 'ninguem', etapa.id, 'X', relogio).ok).toBe(false)
  })

  it('salvar a etapa no formulário não apaga as sub-etapas', () => {
    const { base, admin, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[2]!
    const com = comSubetapas(base, admin, etapa.id, ['Fôrma', 'Armação'])
    const salvo = salvarEtapa(com, admin, obraId, etapa.id, { nome: etapa.nome, bloco: '', peso: '12', inicio: '', previsaoTermino: '', dataConclusao: '', responsavelId: null }, relogio)
    if (!salvo.ok) throw new Error(salvo.erro)
    const depois = salvo.base.etapas.find((item) => item.id === etapa.id)!
    expect(subetapasDaEtapa(depois).map((sub) => sub.nome)).toEqual(['Fôrma', 'Armação'])
  })

  it('não deixa os pesos das etapas passarem de 100%', () => {
    const { base, admin, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[0]!
    const estourou = salvarPesos(base, admin, obraId, { [etapa.id]: '99' })
    expect(estourou.ok ? '' : estourou.erro).toContain('passam de 100%')
  })
})
