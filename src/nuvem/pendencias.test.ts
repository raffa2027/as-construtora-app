import { describe, expect, it } from 'vitest'
import { falhaDeRede, juntarPendencias, totalPendencias, type Pendencias } from '@/nuvem/pendencias'

const p = (tabela: string, parte: Partial<Pendencias[string]>): Pendencias => ({ [tabela]: { novas: [], alteradas: [], apagar: [], ...parte } })

describe('fila de envio sem internet', () => {
  it('linha nova e depois alterada continua nova', () => {
    const junta = juntarPendencias(p('diarios', { novas: ['d1'] }), p('diarios', { alteradas: ['d1'] }))
    expect(junta.diarios).toEqual({ novas: ['d1'], alteradas: [], apagar: [] })
  })

  it('linha nova e depois apagada some da fila', () => {
    const junta = juntarPendencias(p('diarios', { novas: ['d1'] }), p('diarios', { apagar: ['d1'] }))
    expect(totalPendencias(junta)).toBe(0)
  })

  it('linha alterada e depois apagada vira só apagar', () => {
    const junta = juntarPendencias(p('obras', { alteradas: ['o1'] }), p('obras', { apagar: ['o1'] }))
    expect(junta.obras).toEqual({ novas: [], alteradas: [], apagar: ['o1'] })
  })

  it('apagada e depois recriada vira alterada', () => {
    const junta = juntarPendencias(p('obras', { apagar: ['o1'] }), p('obras', { novas: ['o1'] }))
    expect(junta.obras).toEqual({ novas: [], alteradas: ['o1'], apagar: [] })
  })

  it('junta tabelas diferentes', () => {
    const junta = juntarPendencias(p('obras', { alteradas: ['o1'] }), p('diarios', { novas: ['d1'] }))
    expect(totalPendencias(junta)).toBe(2)
  })

  it('reconhece falta de conexão', () => {
    expect(falhaDeRede('TypeError: Network request failed')).toBe(true)
    expect(falhaDeRede('TypeError: Failed to fetch')).toBe(true)
    expect(falhaDeRede('new row violates row-level security policy')).toBe(false)
  })
})
