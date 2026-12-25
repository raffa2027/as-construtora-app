import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { contratosNoFluxo, totaisDoFluxo } from '@/domain/fluxo'
import { custosPorEtapa } from '@/domain/comparativo'
import { daObra, linhasDoFinanceiro, resumoDoFinanceiro } from '@/domain/financeiro'
import { lancamentosDoResumo } from '@/domain/resumoDespesas'
import type { BaseDados, ContratoEmpreitada } from '@/domain/tipos'

const HOJE = '2026-12-12'

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const contrato = {
    id: 'c1', obraId: 'obra-1', etapaId: 'e1', numero: 1, atividade: 'Alvenaria', atividadeId: 'at-1', detalhe: '', empreiteiroId: 'emp', valor: 1000, data: '2026-12-01',
    observacao: '', orcamentoEmpreitadaId: null, anexos: [], situacao: 'aprovado', criadoEm: '2026-12-01T10:00:00Z', criadoPorId: 'eng', criadoPorNome: 'Yuri', atualizadoEm: '2026-12-01T10:00:00Z',
    decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null, dataFim: null, concluidaEm: null, concluidaPorNome: null, avisos: [],
    parcelas: [{ id: 'p1', rotulo: 'Sinal', valor: 600, data: '2026-12-01' }, { id: 'p2', rotulo: 'Parcela 1', valor: 400, data: '2026-12-14' }],
  } as ContratoEmpreitada
  const base: BaseDados = {
    ...inicial, obras: [{ ...inicial.obras[0]!, id: 'obra-1' }], contratosEmpreitada: [contrato],
    pagamentosEmpreitada: [{ id: 'pg1', obraId: 'obra-1', contratoId: 'c1', parcelaId: 'p1', valor: 250, data: '2026-12-05', observacao: '', anexos: [], criadoEm: '2026-12-05T10:00:00Z' } as unknown as BaseDados['pagamentosEmpreitada'][number]],
  }
  return { base, admin: admin.id }
}

describe('financeiro', () => {
  it('junta o que está em aberto e o que foi pago, e separa o vencido', () => {
    const { base, admin } = cenario()
    const linhas = linhasDoFinanceiro(base, admin, HOJE)
    expect(linhas.filter((item) => item.aba === 'pagar').map((item) => [item.detalhe, item.valor, item.vencida])).toEqual([['Sinal', 350, true], ['Parcela 1', 400, false]])
    expect(linhas.filter((item) => item.aba === 'pagos').map((item) => [item.valor, item.data])).toEqual([[250, '2026-12-05']])

    const resumo = resumoDoFinanceiro(linhas, '', (data) => data.startsWith('2026-12'))
    expect(resumo.pagar).toEqual({ vencidos: 350, aVencer: 400, total: 750, feito: 250 })
    expect(resumo.receber).toEqual({ vencidos: 0, aVencer: 0, total: 0, feito: 0 })
    expect(resumoDoFinanceiro(linhas, '', () => false).pagar.feito).toBe(0)
  })

  it('leva contratos e pedidos ao fluxo de caixa, com o mesmo total do Contas a pagar', () => {
    const { base, admin } = cenario()
    const totais = totaisDoFluxo(contratosNoFluxo(base, admin, HOJE))
    expect(totais.pagar).toEqual({ aReceber: 750, atrasado: 350, quitado: 250, previsto: 0 })
  })

  it('leva o reembolso ao engenheiro para A reembolsar e, depois da baixa, para Pagos', () => {
    const { base, admin } = cenario()
    const despesa = { id: 'd1', obraId: 'obra-1', descricao: 'Tinta', valor: 80, data: '2026-12-03', categoriaId: 'x', recebedor: '', anexos: [], criadoEm: '2026-12-03T10:00:00Z', pagoPorEngenheiro: { id: 'eng', nome: 'Yuri' }, reembolso: { situacao: 'a_reembolsar' } } as unknown as BaseDados['despesas'][number]
    const aberta = linhasDoFinanceiro({ ...base, despesas: [despesa] }, admin, HOJE).filter((item) => item.chave === 'reembolso-d1')
    expect(aberta.map((item) => [item.aba, item.valor, item.alvo.tipo])).toEqual([['reembolsar', 80, 'reembolso']])

    const devolvida = { ...despesa, reembolso: { situacao: 'reembolsada' as const, data: '2026-12-09' } }
    const paga = linhasDoFinanceiro({ ...base, despesas: [devolvida] }, admin, HOJE).filter((item) => item.chave === 'reembolso-d1')
    expect(paga.map((item) => [item.aba, item.data, item.detalhe])).toEqual([['pagos', '2026-12-09', 'Reembolso']])
  })

  it('filtra por obra ou pela empresa', () => {
    const { base, admin } = cenario()
    const linhas = linhasDoFinanceiro(base, admin, HOJE)
    expect(linhas.every((item) => daObra(item, 'obra-1'))).toBe(true)
    expect(linhas.some((item) => daObra(item, 'empresa'))).toBe(false)
  })
})

describe('custo da obra com contrato em aberto', () => {
  it('conta o contratado: o pago como pago e o resto como a pagar, sem somar duas vezes', () => {
    const { base } = cenario()
    const lancamentos = lancamentosDoResumo(base, 'obra-1')
    const somar = (aPagar: boolean) => lancamentos.filter((item) => item.aPagar === aPagar).reduce((total, item) => total + item.valor, 0)
    expect([somar(false), somar(true)]).toEqual([250, 750])

    const etapa = { id: 'e1', obraId: 'obra-1', nome: 'Fundação', ordem: 1 } as unknown as BaseDados['etapas'][number]
    expect(custosPorEtapa({ ...base, etapas: [etapa] }, 'obra-1')).toEqual([{ nome: 'Fundação', despesas: 0, material: 0, empreitada: 1000, total: 1000 }])

    const semAprovar = { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => ({ ...item, situacao: 'aguardando' as const })) }
    expect(lancamentosDoResumo(semAprovar, 'obra-1').some((item) => item.aPagar)).toBe(false)
  })
})
