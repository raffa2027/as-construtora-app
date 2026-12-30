import { describe, expect, it } from 'vitest'
import { usoDaEmpresa } from '@/domain/empresas'
import { removerEtapa } from '@/domain/etapas'
import type { BaseDados } from '@/domain/tipos'
import { decidirRemocao, usosDaUnidade } from '@/domain/unidades'

const vazia = {
  obras: [], orcamentos: [], pedidos: [], despesas: [], documentos: [], revisoes: [], contasRecorrentes: [],
  vendasUnidade: [], laudosUnidade: [], matriculasUnidade: [], contratosEmpreitada: [], pagamentosEmpreitada: [], saidasEstoque: [],
}
const base = (partes: object) => ({ ...vazia, ...partes }) as unknown as BaseDados
const documento = (excluida: boolean) => ({ documentos: [{ id: 'd', unidadeId: 'u', empresaId: 'e' }], revisoes: [{ documentoId: 'd', excluida }] })

describe('excluir sem deixar lançamento solto', () => {
  it('apartamento: qualquer vínculo bloqueia, e o motivo diz qual', () => {
    for (const lista of ['vendasUnidade', 'laudosUnidade', 'matriculasUnidade', 'despesas']) {
      expect(usosDaUnidade(base({ [lista]: [{ unidadeId: 'u' }] }), 'u')).toHaveLength(1)
    }
    expect(usosDaUnidade(base(documento(false)), 'u')).toEqual(['documento'])
    expect(usosDaUnidade(base(documento(true)), 'u')).toEqual([])
    expect(decidirRemocao(['venda', 'laudo'])).toMatchObject({ acao: 'bloquear', motivo: expect.stringContaining('venda e laudo') })
  })

  it('empresa: documento, despesa e conta recorrente contam como uso', () => {
    expect(usoDaEmpresa(base(documento(false)), 'e')).toBe(1)
    expect(usoDaEmpresa(base(documento(true)), 'e')).toBe(0)
    expect(usoDaEmpresa(base({ despesas: [{ empresaId: 'e' }], contasRecorrentes: [{ empresaId: 'e' }] }), 'e')).toBe(2)
  })

  it('etapa: despesa, empreitada e saída de estoque bloqueiam', () => {
    for (const lista of ['despesas', 'contratosEmpreitada', 'pagamentosEmpreitada', 'saidasEstoque']) {
      const resultado = removerEtapa(base({ etapas: [{ id: 'x', obraId: 'o' }], [lista]: [{ etapaId: 'x' }] }), 'a', 'x')
      expect(resultado).toMatchObject({ ok: false, erro: expect.stringContaining('não pode ser excluída') })
    }
  })
})
