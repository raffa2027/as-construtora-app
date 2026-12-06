import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { funcoesAtivas, funcoesPadrao, salvarFuncao } from '@/domain/equipes'

const relogio = { novoId: () => 'nova-funcao', agora: () => '2026-12-06T10:00:00.000Z' }

describe('funções da equipe', () => {
  const base = criarBaseInicial()
  const adminId = base.usuarios[0]!.id

  it('começa com as funções padrão, sem repetir id', () => {
    const padrao = funcoesPadrao()
    expect(padrao.length).toBeGreaterThan(5)
    expect(new Set(padrao.map((item) => item.id)).size).toBe(padrao.length)
    expect(padrao.find((item) => item.nome === 'Operador de máquina')?.id).toBe('funcao-operador-de-maquina')
  })

  it('não aceita nome que já existe', () => {
    expect(salvarFuncao(base, adminId, null, { nome: 'pedreiro', ativa: true }, relogio).ok).toBe(false)
  })

  it('o administrador cria e não aceita nome repetido', () => {
    const criado = salvarFuncao(base, adminId, null, { nome: '  Impermeabilizador  ', ativa: true }, relogio)
    expect(criado.ok).toBe(true)
    if (!criado.ok) return
    const duplicado = salvarFuncao(criado.base, adminId, null, { nome: 'impermeabilizador', ativa: true }, relogio)
    expect(duplicado.ok).toBe(false)
  })

  it('inativar tira da lista de escolha', () => {
    const comLista = { ...base, funcoesEquipe: funcoesPadrao() }
    const alterado = salvarFuncao(comLista, adminId, 'funcao-pedreiro', { nome: 'Pedreiro', ativa: false }, relogio)
    expect(alterado.ok).toBe(true)
    if (!alterado.ok) return
    expect(funcoesAtivas(alterado.base).some((item) => item.id === 'funcao-pedreiro')).toBe(false)
    expect(alterado.base.funcoesEquipe.some((item) => item.id === 'funcao-pedreiro')).toBe(true)
  })

  it('quem não gerencia equipes é barrado', () => {
    const semUsuario = salvarFuncao(base, 'ninguem', null, { nome: 'Pintor', ativa: true }, relogio)
    expect(semUsuario.ok).toBe(false)
  })
})
