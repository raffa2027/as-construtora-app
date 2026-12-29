import { beforeEach, describe, expect, it, vi } from 'vitest'
import { importarReferencia } from '@/nuvem/sinapi'

const meses = new Set<string>()
const falhas = { publicar: false, apagar: '' }

vi.mock('@/nuvem/cliente', () => ({
  supabase: {
    from: (tabela: string) => ({
      insert: async (linha: { mes: string }) => { if (tabela === 'sinapi_referencia') meses.add(linha.mes); return { error: null } },
      select: () => ({ neq: async (_coluna: string, fica: string) => ({ data: [...meses].filter((mes) => mes !== fica).map((mes) => ({ mes })), error: null }) }),
      delete: () => ({ eq: async (_coluna: string, mes: string) => { if (mes === falhas.apagar) return { error: { message: 'sem resposta' } }; meses.delete(mes); return { error: null } } }),
    }),
    rpc: async () => ({ error: falhas.publicar ? { message: 'incompleta' } : null }),
  },
}))

const referencia = { mes: '2026-11', uf: 'GO', itens: [] }

describe('importação da SINAPI', () => {
  beforeEach(() => {
    meses.clear()
    meses.add('2026-09').add('2026-10')
    falhas.publicar = false
    falhas.apagar = ''
  })
  it('depois de publicar, fica só o mês novo', async () => {
    expect(await importarReferencia(referencia, false, () => {})).toBe(true)
    expect([...meses]).toEqual(['2026-11'])
  })
  it('se a publicação falhar, os meses antigos continuam e o novo sai', async () => {
    falhas.publicar = true
    await expect(importarReferencia(referencia, false, () => {})).rejects.toThrow('incompleta')
    expect([...meses]).toEqual(['2026-09', '2026-10'])
  })
  it('avisa quando um mês antigo não pôde ser apagado, sem desfazer o novo', async () => {
    falhas.apagar = '2026-10'
    expect(await importarReferencia(referencia, false, () => {})).toBe(false)
    expect([...meses]).toEqual(['2026-10', '2026-11'])
  })
})
