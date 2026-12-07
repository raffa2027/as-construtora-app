import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { salvarAvanco } from '@/domain/avanco'
import { concluirObra, etapasPendentes, reabrirObra } from '@/domain/encerramento'
import { estruturaVazia } from '@/domain/estrutura'
import { relogioReal } from '@/domain/operacoes'
import type { BaseDados, Etapa } from '@/domain/tipos'

const relogio = relogioReal()
const SEXTA = '2026-12-04'
const SEMANA = '2026-11-30'

function cenario(comEtapas = true): { base: BaseDados; admin: string } {
  const inicial = criarBaseInicial()
  const etapa = (id: string, nome: string, peso: number): Etapa => ({ id, obraId: 'obra-1', nome, bloco: '', ordem: 1, peso, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null })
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
      etapas: comEtapas ? [etapa('a', 'Fundação', 40), etapa('b', 'Pintura', 60)] : [],
    },
  }
}

const avanco = (base: BaseDados, admin: string, percentuais: Record<string, number>) => {
  const resultado = salvarAvanco(base, admin, 'obra-1', { semana: SEMANA, percentuais, observacao: '', justificativa: '' }, SEXTA, relogio)
  if (!resultado.ok) throw new Error(resultado.erro)
  return resultado.base
}

describe('concluir obra', () => {
  it('não conclui com etapa abaixo de 100% e diz qual é', () => {
    const { base, admin } = cenario()
    const parcial = avanco(base, admin, { a: 100, b: 80 })
    expect(etapasPendentes(parcial, 'obra-1').map((item) => item.etapa.nome)).toEqual(['Pintura'])
    const resultado = concluirObra(parcial, admin, 'obra-1', SEXTA)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.erro).toContain('Pintura 80%')
  })

  it('sem avanço lançado, todas as etapas aparecem como pendentes', () => {
    const { base, admin } = cenario()
    expect(etapasPendentes(base, 'obra-1')).toHaveLength(2)
    expect(concluirObra(base, admin, 'obra-1', SEXTA).ok).toBe(false)
  })

  it('não conclui obra sem etapas', () => {
    const { base, admin } = cenario(false)
    const resultado = concluirObra(base, admin, 'obra-1', SEXTA)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.erro).toContain('etapas')
  })

  it('conclui com tudo em 100% e grava a data real de término', () => {
    const { base, admin } = cenario()
    const pronta = avanco(base, admin, { a: 100, b: 100 })
    const resultado = concluirObra(pronta, admin, 'obra-1', SEXTA)
    expect(resultado.ok).toBe(true)
    if (!resultado.ok) return
    const obra = resultado.base.obras[0]!
    expect(obra.status).toBe('OBRA CONCLUÍDA')
    expect(obra.dataRealTermino).toBe(SEXTA)
    expect(concluirObra(resultado.base, admin, 'obra-1', SEXTA).ok).toBe(false)
  })

  it('quem não tem permissão não conclui', () => {
    const { base, admin } = cenario()
    const pronta = avanco(base, admin, { a: 100, b: 100 })
    expect(concluirObra(pronta, 'ninguem', 'obra-1', SEXTA).ok).toBe(false)
  })
})

describe('reabrir obra', () => {
  it('exige motivo, volta para execução e anota nas observações', () => {
    const { base, admin } = cenario()
    const pronta = avanco(base, admin, { a: 100, b: 100 })
    const concluida = concluirObra(pronta, admin, 'obra-1', SEXTA)
    if (!concluida.ok) throw new Error(concluida.erro)
    expect(reabrirObra(concluida.base, admin, 'obra-1', '  ', SEXTA).ok).toBe(false)
    const reaberta = reabrirObra(concluida.base, admin, 'obra-1', 'Falta refazer a pintura', SEXTA)
    expect(reaberta.ok).toBe(true)
    if (!reaberta.ok) return
    const obra = reaberta.base.obras[0]!
    expect(obra.status).toBe('EM EXECUÇÃO')
    expect(obra.dataRealTermino).toBeNull()
    expect(obra.observacoes).toContain('Falta refazer a pintura')
  })

  it('só reabre obra concluída', () => {
    const { base, admin } = cenario()
    expect(reabrirObra(base, admin, 'obra-1', 'Motivo qualquer', SEXTA).ok).toBe(false)
  })
})

describe('engenheiro', () => {
  it('o perfil padrão do engenheiro pode concluir a obra em que atua, e não a de outro', () => {
    const { base, admin } = cenario()
    const pronta = avanco(base, admin, { a: 100, b: 100 })
    const perfil = pronta.perfis.find((item) => item.codigo === 'engenheiro')!
    const engenheiro = { ...pronta.usuarios.find((item) => item.administradorGeral)!, id: 'eng-1', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
    const comEngenheiro = { ...pronta, usuarios: [...pronta.usuarios, engenheiro] }
    expect(concluirObra(comEngenheiro, 'eng-1', 'obra-1', SEXTA).ok).toBe(true)
    const semVinculo = { ...comEngenheiro, usuarios: comEngenheiro.usuarios.map((item) => (item.id === 'eng-1' ? { ...item, obraIds: [] } : item)) }
    expect(concluirObra(semVinculo, 'eng-1', 'obra-1', SEXTA).ok).toBe(false)
  })

  it('o engenheiro que atua na obra concluída consegue reabri-la', () => {
    const { base, admin } = cenario()
    const pronta = avanco(base, admin, { a: 100, b: 100 })
    const perfil = pronta.perfis.find((item) => item.codigo === 'engenheiro')!
    const engenheiro = { ...pronta.usuarios.find((item) => item.administradorGeral)!, id: 'eng-2', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
    const comEngenheiro = { ...pronta, usuarios: [...pronta.usuarios, engenheiro] }
    const concluida = concluirObra(comEngenheiro, 'eng-2', 'obra-1', SEXTA)
    if (!concluida.ok) throw new Error(concluida.erro)
    const reaberta = reabrirObra(concluida.base, 'eng-2', 'obra-1', 'Falta refazer a pintura.', SEXTA)
    expect(reaberta.ok ? 'ok' : reaberta.erro).toBe('ok')
    if (reaberta.ok) expect(reaberta.base.obras.find((item) => item.id === 'obra-1')?.status).toBe('EM EXECUÇÃO')
  })
})
