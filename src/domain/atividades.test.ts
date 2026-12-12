import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { atividadesOrdenadas, definirAtividadeAtiva, excluirAtividade, salvarAtividade, usoDaAtividade } from '@/domain/atividades'
import type { BaseDados, ContratoEmpreitada } from '@/domain/tipos'

let contador = 0
const novoId = () => `at-${++contador}`

function cenario() {
  const inicial = criarBaseInicial()
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: [] as string[] }
  return { base: { ...inicial, usuarios: [...inicial.usuarios, eng] } as BaseDados, eng: 'eng', admin: modelo.id }
}

describe('banco de atividades de empreitada', () => {
  it('o engenheiro cadastra, e só o administrador corrige, inativa ou exclui', () => {
    const { base, eng, admin } = cenario()
    const a = salvarAtividade(base, eng, { nome: '  Alvenaria   de vedação ' }, novoId)
    if (!a.ok) throw new Error(a.erro)
    expect(a.base.atividadesEmpreitada).toEqual([{ id: a.id, nome: 'Alvenaria de vedação' }])
    expect(salvarAtividade(a.base, eng, { nome: 'alvenaria de VEDAÇÃO' }, novoId).ok).toBe(false)
    expect(salvarAtividade(a.base, eng, { nome: ' ' }, novoId).ok).toBe(false)
    expect(salvarAtividade(a.base, eng, { id: a.id, nome: 'Alvenaria' }, novoId).ok).toBe(false)
    expect(definirAtividadeAtiva(a.base, eng, a.id!, false).ok).toBe(false)
    expect(excluirAtividade(a.base, eng, a.id!).ok).toBe(false)
    const corrigida = salvarAtividade(a.base, admin, { id: a.id, nome: 'Alvenaria' }, novoId)
    if (!corrigida.ok) throw new Error(corrigida.erro)
    const inativa = definirAtividadeAtiva(corrigida.base, admin, a.id!, false)
    if (!inativa.ok) throw new Error(inativa.erro)
    expect(inativa.base.atividadesEmpreitada[0]).toMatchObject({ nome: 'Alvenaria', inativo: true })
    const reativada = definirAtividadeAtiva(inativa.base, admin, a.id!, true)
    if (!reativada.ok) throw new Error(reativada.erro)
    expect(reativada.base.atividadesEmpreitada[0]!.inativo).toBeUndefined()
    expect(excluirAtividade(reativada.base, admin, a.id!).ok).toBe(true)
  })

  it('não exclui atividade em uso, e a correção do nome vale nos contratos', () => {
    const { base, admin } = cenario()
    const a = salvarAtividade(base, admin, { nome: 'Reboco' }, novoId)
    if (!a.ok) throw new Error(a.erro)
    const contrato = { id: 'c1', atividade: 'Reboco', atividadeId: a.id } as ContratoEmpreitada
    const comContrato = { ...a.base, contratosEmpreitada: [contrato] }
    expect(usoDaAtividade(comContrato, a.id!)).toEqual({ contratos: 1, empreiteiros: 0 })
    expect(excluirAtividade(comContrato, admin, a.id!).ok).toBe(false)
    const renomeada = salvarAtividade(comContrato, admin, { id: a.id, nome: 'Reboco paulista' }, novoId)
    if (!renomeada.ok) throw new Error(renomeada.erro)
    expect(renomeada.base.contratosEmpreitada[0]!.atividade).toBe('Reboco paulista')
    const comEmpreiteiro = { ...a.base, pessoas: [{ ...base.pessoas[0], id: 'p', atividadeIds: [a.id!] } as never] }
    expect(excluirAtividade(comEmpreiteiro, admin, a.id!).ok).toBe(false)
  })

  it('lista as ativas primeiro, em ordem alfabética', () => {
    const base = { atividadesEmpreitada: [{ id: '1', nome: 'Pintura', inativo: true }, { id: '2', nome: 'Reboco' }, { id: '3', nome: 'Alvenaria' }] }
    expect(atividadesOrdenadas(base).map((item) => item.nome)).toEqual(['Alvenaria', 'Reboco', 'Pintura'])
  })
})
