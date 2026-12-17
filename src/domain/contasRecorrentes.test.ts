import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { definirContaRecorrenteAtiva, excluirContaRecorrente, gerarContasRecorrentes, salvarContaRecorrente, vencimentoNoMes } from '@/domain/contasRecorrentes'
import { excluirDespesa } from '@/domain/despesas'
import type { BaseDados, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { agora: () => '2026-12-12T10:00:00.000Z', novoId: () => `id-${++n}` } as Relogio

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...admin, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: [] }
  const base: BaseDados = {
    ...inicial, usuarios: [...inicial.usuarios, eng],
    gruposDespesa: [{ id: 'g2', nome: 'Empresa', uso: 'empresa' }],
    categoriasDespesa: [{ id: 'c2', grupoId: 'g2', nome: 'Contabilidade' }],
  }
  return { base, admin, eng: 'eng' }
}
const entrada = { obraId: null, categoriaId: 'c2', detalhe: '', valor: 800, primeiroVencimento: '2026-12-10' }

describe('contas recorrentes', () => {
  it('só o administrador cadastra; categoria, valor e data são obrigatórios', () => {
    const { base, admin, eng } = cenario()
    expect(salvarContaRecorrente(base, eng, entrada, '2026-12-12', relogio).ok).toBe(false)
    expect(salvarContaRecorrente(base, admin.id, { ...entrada, categoriaId: '' }, '2026-12-12', relogio).ok).toBe(false)
    expect(salvarContaRecorrente(base, admin.id, { ...entrada, valor: 0 }, '2026-12-12', relogio).ok).toBe(false)
    expect(salvarContaRecorrente(base, admin.id, { ...entrada, primeiroVencimento: '' }, '2026-12-12', relogio).ok).toBe(false)
    expect(salvarContaRecorrente(base, admin.id, { ...entrada, primeiroVencimento: '2024-01-10' }, '2026-12-12', relogio).ok).toBe(false)
    const ok = salvarContaRecorrente(base, admin.id, entrada, '2026-12-12', relogio)
    expect(ok.ok && ok.base.contasRecorrentes[0]).toMatchObject({ dia: 10, inicio: '2026-12', ativa: true, valor: 800 })
  })

  it('cria a conta a pagar do mês e do mês que vem, uma vez só', () => {
    const { base, admin } = cenario()
    const cad = salvarContaRecorrente(base, admin.id, entrada, '2026-12-12', relogio)
    if (!cad.ok) throw new Error(cad.erro)
    const gerou = gerarContasRecorrentes(cad.base, '2026-12-12', admin, relogio.agora())
    expect(gerou.criadas).toBe(2)
    expect(gerou.base.despesas.map((d) => d.vencimento)).toEqual(['2026-12-10', '2027-01-10'])
    expect(gerou.base.despesas[0]).toMatchObject({ situacao: 'a_pagar', valor: 800, obraId: null, descricao: 'Contabilidade · ref. dezembro de 2026', recorrenciaId: cad.id })
    expect(gerarContasRecorrentes(gerou.base, '2026-12-20', admin, relogio.agora()).criadas).toBe(0)
    const adiante = gerarContasRecorrentes(gerou.base, '2027-01-02', admin, relogio.agora())
    expect(adiante.criadas).toBe(1)
    expect(adiante.base.despesas.at(-1)!.vencimento).toBe('2027-02-10')
  })

  it('conta excluída não volta; pausada não gera; ao retomar não cria os meses parados', () => {
    const { base, admin } = cenario()
    const cad = salvarContaRecorrente(base, admin.id, entrada, '2026-12-12', relogio)
    if (!cad.ok) throw new Error(cad.erro)
    const gerou = gerarContasRecorrentes(cad.base, '2026-12-12', admin, relogio.agora())
    const sem = excluirDespesa(gerou.base, admin.id, gerou.base.despesas[0]!.id)
    if (!sem.ok) throw new Error(sem.erro)
    expect(gerarContasRecorrentes(sem.base, '2026-12-12', admin, relogio.agora()).criadas).toBe(0)
    const pausada = definirContaRecorrenteAtiva(sem.base, admin.id, cad.id!, false, '2026-12-12')
    if (!pausada.ok) throw new Error(pausada.erro)
    expect(gerarContasRecorrentes(pausada.base, '2027-04-01', admin, relogio.agora()).criadas).toBe(0)
    const retomada = definirContaRecorrenteAtiva(pausada.base, admin.id, cad.id!, true, '2027-04-01')
    if (!retomada.ok) throw new Error(retomada.erro)
    expect(gerarContasRecorrentes(retomada.base, '2027-04-01', admin, relogio.agora()).base.despesas.map((d) => d.vencimento)).toEqual(['2027-01-10', '2027-04-10', '2027-05-10'])
  })

  it('dia 31 vira o último dia dos meses curtos; excluir o cadastro mantém as contas criadas', () => {
    expect(vencimentoNoMes('2027-02', 31)).toBe('2027-02-28')
    expect(vencimentoNoMes('2027-04', 31)).toBe('2027-04-30')
    expect(vencimentoNoMes('2027-03', 31)).toBe('2027-03-31')
    const { base, admin } = cenario()
    const cad = salvarContaRecorrente(base, admin.id, entrada, '2026-12-12', relogio)
    if (!cad.ok) throw new Error(cad.erro)
    const gerou = gerarContasRecorrentes(cad.base, '2026-12-12', admin, relogio.agora())
    const apagado = excluirContaRecorrente(gerou.base, admin.id, cad.id!)
    expect(apagado.ok && apagado.base.contasRecorrentes).toEqual([])
    expect(apagado.ok && apagado.base.despesas).toHaveLength(2)
  })

  it('editar muda valor e dia para os próximos meses', () => {
    const { base, admin } = cenario()
    const cad = salvarContaRecorrente(base, admin.id, entrada, '2026-12-12', relogio)
    if (!cad.ok) throw new Error(cad.erro)
    const edit = salvarContaRecorrente(cad.base, admin.id, { id: cad.id, obraId: null, categoriaId: 'c2', detalhe: 'Mensalidade', valor: 900, dia: 5 }, '2026-12-12', relogio)
    expect(edit.ok && edit.base.contasRecorrentes[0]).toMatchObject({ valor: 900, dia: 5, detalhe: 'Mensalidade', inicio: '2026-12' })
    expect(salvarContaRecorrente(cad.base, admin.id, { id: cad.id, obraId: null, categoriaId: 'c2', detalhe: '', valor: 900, dia: 40 }, '2026-12-12', relogio).ok).toBe(false)
  })
})
