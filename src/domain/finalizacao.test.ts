import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { finalizarEmpreendimento, pendenciasParaFinalizar, reabrirEmpreendimento } from '@/domain/encerramento'
import type { BaseDados, Obra } from '@/domain/tipos'
import { documentosQueFaltam } from '@/domain/vendas'

function montar(extra: Partial<BaseDados> = {}): { base: BaseDados; admin: string } {
  const inicial = criarBaseInicial()
  const perfilId = inicial.perfis.find((item) => item.codigo === 'admin')!.id
  const admin = { id: 'adm', nome: 'Dono', email: 'a@b.test', perfilId, ativo: true, obraIds: [], administradorGeral: true } as unknown as BaseDados['usuarios'][number]
  const obra = { id: 'o', nome: 'Obra', status: 'OBRA CONCLUÍDA', observacoes: '', engenheiroId: null, encarregadoId: null } as unknown as Obra
  return { base: { ...inicial, usuarios: [admin], obras: [obra], ...extra }, admin: 'adm' }
}
const hoje = '2026-12-29'

describe('finalizar empreendimento', () => {
  it('obra sem apartamentos e sem contas finaliza e pode ser reaberta com motivo', () => {
    const { base, admin } = montar()
    const feito = finalizarEmpreendimento(base, admin, 'o', hoje)
    if (!feito.ok) throw new Error(feito.erro)
    expect(feito.base.obras[0]).toMatchObject({ status: 'EMPREENDIMENTO FINALIZADO', dataFinalizacaoEmpreendimento: hoje })
    expect(reabrirEmpreendimento(feito.base, admin, 'o', '', hoje).ok).toBe(false)
    const volta = reabrirEmpreendimento(feito.base, admin, 'o', 'faltou um acerto', hoje)
    if (!volta.ok) throw new Error(volta.erro)
    expect(volta.base.obras[0]).toMatchObject({ status: 'OBRA CONCLUÍDA', dataFinalizacaoEmpreendimento: null })
  })

  it('apartamento sem venda e conta em aberto impedem', () => {
    const { base, admin } = montar({
      unidades: [{ id: 'u', obraId: 'o', numero: '101', bloco: '' } as unknown as BaseDados['unidades'][number]],
      despesas: [{ id: 'd', obraId: 'o', situacao: 'a_pagar', valor: 10 } as unknown as BaseDados['despesas'][number]],
    })
    const faltas = pendenciasParaFinalizar(base, 'o', hoje).join(' ')
    expect(faltas).toContain('101')
    expect(faltas).toContain('1 conta a pagar')
    expect(finalizarEmpreendimento(base, admin, 'o', hoje).ok).toBe(false)
  })

  it('a venda pede laudo e matrícula', () => {
    expect(documentosQueFaltam({ laudosUnidade: [], matriculasUnidade: [] }, 'u')).toContain('o laudo e a matrícula')
    const laudo = { unidadeId: 'u', laudoEm: hoje } as BaseDados['laudosUnidade'][number]
    const matricula = { unidadeId: 'u', numero: '123' } as BaseDados['matriculasUnidade'][number]
    expect(documentosQueFaltam({ laudosUnidade: [laudo], matriculasUnidade: [] }, 'u')).toContain('Falta a matrícula (registro)')
    expect(documentosQueFaltam({ laudosUnidade: [laudo], matriculasUnidade: [matricula] }, 'u')).toBeNull()
  })
})
