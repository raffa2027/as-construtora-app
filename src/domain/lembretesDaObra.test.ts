import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import type { BaseDados, Obra } from '@/domain/tipos'

const inicial = criarBaseInicial()
const admin = inicial.usuarios.find((item) => item.administradorGeral)!
const perfil = inicial.perfis.find((item) => item.id === admin.perfilId)!
const obra = { id: 'o1', nome: 'Aurora', status: 'EM PLANEJAMENTO', inicio: null, previsaoTermino: null, equipeIds: [] } as unknown as Obra
const lembretes = (mudanca: Partial<Obra>, extra: Partial<BaseDados> = {}) =>
  alertasDoUsuario({ ...inicial, obras: [{ ...obra, ...mudanca }], ...extra }, admin, perfil, '2026-12-27').filter((item) => item.id.startsWith('obra-'))

describe('lembretes do cadastro da obra', () => {
  it('em planejamento sem sinal de começo não avisa', () => {
    expect(lembretes({})).toHaveLength(0)
    expect(lembretes({ inicio: '2027-01-10' })).toHaveLength(0)
  })

  it('em planejamento com a data de início vencida ou compra aprovada pede para mudar o status', () => {
    expect(lembretes({ inicio: '2026-12-01' })[0]!.titulo).toContain('parece ter começado')
    const compra = { id: 'p1', obraId: 'o1', situacao: 'aprovado', criadoEm: '2026-12-20T10:00:00.000Z', decididoEm: null } as BaseDados['pedidos'][number]
    expect(lembretes({}, { pedidos: [compra] })[0]!.detalhe).toContain('pedido de compra aprovado')
  })

  it('fora do planejamento cobra o regime e a empresa até serem informados', () => {
    expect(lembretes({ status: 'EM EXECUÇÃO' })[0]!.titulo).toBe('Falta definir o regime e a empresa responsável: Aurora')
    const completa = lembretes({ status: 'EM EXECUÇÃO', empresaDeVendasId: 'e1' }, { dadosFiscaisObra: [{ id: 'o1', obraId: 'o1', regime: 'convencional' }] })
    expect(completa).toHaveLength(0)
  })
})
