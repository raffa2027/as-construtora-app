import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { salvarConfiguracaoDeVendas } from '@/domain/empresas'
import { criarObraDeVendasDeTeste, obraDeVendasDeTeste } from '@/domain/dadosDeVendasDeTeste'
import { resultadoDaObra } from '@/domain/resultado'
import { contasAReceber } from '@/domain/vendas'
import type { Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `t-${++n}`, agora: () => '2026-12-20T12:00:00.000Z' }

describe('obra fictícia de vendas', () => {
  it('cria a obra concluída, com vendas e custos, e o resultado fecha', () => {
    const base0 = criarBaseInicial()
    // com sub-etapas no modelo, como na base real
    const inicial = { ...base0, modeloEtapas: base0.modeloEtapas.map((item, i) => (i === 0 ? { ...item, subetapas: ['Escavação', 'Formas', 'Armação'] } : item)) }
    const admin = inicial.usuarios.find((u) => u.administradorGeral)!
    const feito = criarObraDeVendasDeTeste(inicial, admin.id, '2026-12-20', relogio)
    if (!feito.ok) throw new Error(feito.erro)
    expect(obraDeVendasDeTeste(feito.base)).toBe(true)
    expect(criarObraDeVendasDeTeste(feito.base, admin.id, '2026-12-20', relogio).ok).toBe(false)
    const obra = feito.base.obras.find((o) => o.nome.includes('[teste vendas]'))!
    expect(obra.status).toBe('OBRA CONCLUÍDA')
    expect(feito.base.etapas.some((e) => e.obraId === obra.id && (e.subetapas ?? []).length > 0)).toBe(true)
    const r = resultadoDaObra(feito.base, obra.id, true)
    if (!r.pronto) throw new Error(r.motivos.join(' | '))
    expect(r.unidades).toHaveLength(6)
    expect(r.totais.unidadesVendidas).toBe(5)
    expect(r.totais.receitaCaixa).toBe(168000 + 165000 + 172000 + 170000)
    expect(r.totais.receitaExtra).toBe(6000 + 4000)
    expect(r.totais.perdaComInadimplencia).toBe(1000)
    const sem = resultadoDaObra(feito.base, obra.id, false)
    if (!sem.pronto) throw new Error('x')
    expect(sem.totais.resultado).toBeGreaterThan(r.totais.resultado)
    expect(r.unidades.find((u) => u.titulo.includes('103'))!.rotuloDoImposto).toBe('RET 4%')
    // as contas a receber trazem a Caixa prevista (venda em andamento) e a parcela vencida
    const contas = contasAReceber(feito.base, '2026-12-20')
    expect(contas.some((c) => c.tipo === 'caixa' && c.situacao === 'a_receber')).toBe(true)
  })
  it('funciona também com as etapas simples ligadas (só contrato e dinheiro recebido)', () => {
    const base0 = criarBaseInicial()
    const admin = base0.usuarios.find((u) => u.administradorGeral)!
    const simples = salvarConfiguracaoDeVendas(base0, admin.id, { jurosMensalPercentual: 1, multaPercentual: 2, etapasDesligadas: ['documentos', 'conformidade', 'conforme', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento'] })
    if (!simples.ok) throw new Error(simples.erro)
    const feito = criarObraDeVendasDeTeste(simples.base, admin.id, '2026-12-20', relogio)
    if (!feito.ok) throw new Error(feito.erro)
    const obra = feito.base.obras.find((o) => o.nome.includes('[teste vendas]'))!
    const r = resultadoDaObra(feito.base, obra.id, true)
    expect(r.pronto).toBe(true)
  })

})
