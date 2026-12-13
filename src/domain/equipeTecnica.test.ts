import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import {
  contratosServicoSemAnexo, darBaixaNaParcelaDeServico, editarContratoServico, excluirContratoServico, parcelasDeServicoParaPagar, gerarParcelasMensais, lancamentosDaEquipe, parcelasDeServicoEmAtencao, parcelasDoContratoServico, registrarGratificacao,
  registrarPagamentoServico, salvarContratoServico,
} from '@/domain/equipeTecnica'
import type { Resultado } from '@/domain/operacoes'
import { resumoDeDespesas } from '@/domain/resumoDespesas'
import type { BaseDados, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { agora: () => '2026-12-13T10:00:00Z', novoId: () => `id-${(contador += 1)}` }

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.perfilId === inicial.perfis.find((p) => p.codigo === 'admin')!.id)!
  const base: BaseDados = {
    ...inicial,
    obras: [...inicial.obras, { ...inicial.obras[0]!, id: 'obra-1', nome: 'Obra 1' }],
    pessoas: [
      { id: 'pe1', papeis: ['ENGENHEIRO'], nome: 'Eng Ana' } as BaseDados['pessoas'][number],
      { id: 'pe2', papeis: ['ENCARREGADO'], nome: 'Enc Bia' } as BaseDados['pessoas'][number],
    ],
    gruposDespesa: [{ id: 'g2', nome: 'Mão de obra', uso: 'obra' }],
    categoriasDespesa: [
      { id: 'cat-equipe-tecnica--engenheiro', grupoId: 'g2', nome: 'Equipe técnica: Engenheiro', automatica: true },
      { id: 'cat-equipe-tecnica--encarregado', grupoId: 'g2', nome: 'Equipe técnica: Encarregado', automatica: true },
      { id: 'cat-gratificacões', grupoId: 'g2', nome: 'Gratificações', automatica: true },
    ],
  }
  return { base, admin }
}
const aceita = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r }

describe('equipe técnica', () => {
  it('gera uma parcela por mês, no mesmo dia, e respeita fim de mês curto', () => {
    const r = gerarParcelasMensais(1000, '2026-01-31', '2026-04-30')
    expect(r).toMatchObject({ ok: true, datas: ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'], total: 4000 })
    expect(gerarParcelasMensais(0, '2026-01-01', '2026-02-01').ok).toBe(false)
    expect(gerarParcelasMensais(100, '2026-02-01', '2026-01-01').ok).toBe(false)
  })

  it('só o administrador cria contrato e só com parceiro da função', () => {
    const { base, admin } = cenario()
    const eng = base.usuarios.find((u) => u.id !== admin.id)
    const entrada = { funcao: 'engenheiro' as const, pessoaId: 'pe1', valorMensal: 1000, inicio: '2026-12-10', fim: '2027-02-10', observacao: '' }
    if (eng) expect(salvarContratoServico(base, eng.id, 'obra-1', entrada, relogio).ok).toBe(false)
    expect(salvarContratoServico(base, admin.id, 'obra-1', { ...entrada, pessoaId: 'pe2' }, relogio).ok).toBe(false)
    const ok = aceita(salvarContratoServico(base, admin.id, 'obra-1', entrada, relogio))
    const contrato = ok.base.contratosServico[0]!
    expect(contrato).toMatchObject({ valor: 3000, numero: 1, funcao: 'engenheiro' })
    expect(contrato.parcelas.map((p) => p.data)).toEqual(['2026-12-10', '2027-01-10', '2027-02-10'])
  })

  it('pagamento tem trava de saldo; gratificação fica fora do contratado e do saldo', () => {
    const { base, admin } = cenario()
    let atual = aceita(salvarContratoServico(base, admin.id, 'obra-1', { funcao: 'encarregado', pessoaId: 'pe2', valorMensal: 500, inicio: '2026-12-10', fim: '2027-01-10', observacao: '' }, relogio)).base
    const contrato = atual.contratosServico[0]!
    expect(registrarPagamentoServico(atual, admin.id, contrato.id, { data: '2026-12-10', valor: 1500, observacao: '' }, relogio).ok).toBe(false)
    atual = aceita(registrarPagamentoServico(atual, admin.id, contrato.id, { data: '2026-12-10', valor: 500, observacao: '', parcelaId: contrato.parcelas[0]!.id }, relogio)).base
    expect(parcelasDoContratoServico(atual.contratosServico[0]!, '2026-12-13')[0]!.situacao).toBe('paga')
    expect(registrarGratificacao(atual, admin.id, contrato.id, { data: '2027-02-01', valor: 300, motivo: '' }, relogio).ok).toBe(false)
    atual = aceita(registrarGratificacao(atual, admin.id, contrato.id, { data: '2027-02-01', valor: 300, motivo: 'Economia na obra' }, relogio)).base
    expect(atual.contratosServico[0]!.valor).toBe(1000)
    expect(lancamentosDaEquipe(atual, 'obra-1')).toEqual([
      { categoriaId: 'cat-equipe-tecnica--encarregado', valor: 500, mes: '2026-12' },
      { categoriaId: 'cat-gratificacões::encarregado::pe2', valor: 300, mes: '2027-02', nome: 'Gratificação · Encarregado Enc Bia' },
    ])
    expect(excluirContratoServico(atual, admin.id, contrato.id).ok).toBe(false)
    const resumo = resumoDeDespesas(atual, 'obra-1', '')
    expect(resumo.pago).toBe(800)
    expect(resumo.grupos[0]!.categorias.map((c) => c.nome).sort()).toEqual(['Equipe técnica: Encarregado', 'Gratificação · Encarregado Enc Bia'])
  })

  it('avisa o administrador de parcela perto, atrasada e de contrato sem anexo', () => {
    const { base, admin } = cenario()
    const atual = aceita(salvarContratoServico(base, admin.id, 'obra-1', { funcao: 'engenheiro', pessoaId: 'pe1', valorMensal: 1000, inicio: '2026-12-10', fim: '2026-12-10', observacao: '' }, relogio)).base
    expect(parcelasDeServicoEmAtencao(atual, admin.id, '2026-12-13')).toHaveLength(1)
    expect(parcelasDeServicoEmAtencao(atual, admin.id, '2026-12-13')[0]!.situacao).toBe('atrasada')
    expect(contratosServicoSemAnexo(atual, admin.id)).toHaveLength(1)
    const textos = alertasDoUsuario(atual, admin, atual.perfis.find((x) => x.id === admin.perfilId)!, '2026-12-13').map((a) => a.id)
    expect(textos.some((id) => id.startsWith('servico-parcela-'))).toBe(true)
    expect(textos.some((id) => id.startsWith('servico-sem-contrato-'))).toBe(true)
  })

  it('dá baixa pela parcela inteira e ela sai das contas a pagar, ficando nas pagas', () => {
    const { base, admin } = cenario()
    let atual = aceita(salvarContratoServico(base, admin.id, 'obra-1', { funcao: 'engenheiro', pessoaId: 'pe1', valorMensal: 1000, inicio: '2026-12-20', fim: '2027-01-20', observacao: '' }, relogio)).base
    const contrato = atual.contratosServico[0]!
    expect(parcelasDeServicoParaPagar(atual, admin.id, '2026-12-13').filter((l) => l.situacao !== 'paga')).toHaveLength(2)
    atual = aceita(darBaixaNaParcelaDeServico(atual, admin.id, contrato.id, contrato.parcelas[0]!.id, '2026-12-13', relogio)).base
    const linhas = parcelasDeServicoParaPagar(atual, admin.id, '2026-12-13')
    expect(linhas.filter((l) => l.situacao !== 'paga')).toHaveLength(1)
    expect(linhas.filter((l) => l.situacao === 'paga')).toHaveLength(1)
    expect(darBaixaNaParcelaDeServico(atual, admin.id, contrato.id, contrato.parcelas[0]!.id, '2026-12-13', relogio).ok).toBe(false)
  })

  it('edita o contrato: parcela com pagamento fica como está e as outras são refeitas', () => {
    const { base, admin } = cenario()
    let atual = aceita(salvarContratoServico(base, admin.id, 'obra-1', { funcao: 'engenheiro', pessoaId: 'pe1', valorMensal: 1000, inicio: '2026-12-10', fim: '2027-02-10', observacao: '' }, relogio)).base
    const contrato = atual.contratosServico[0]!
    atual = aceita(registrarPagamentoServico(atual, admin.id, contrato.id, { data: '2026-12-10', valor: 1000, observacao: '', parcelaId: contrato.parcelas[0]!.id }, relogio)).base
    const outro = { id: 'pe3', papeis: ['ENGENHEIRO'], nome: 'Eng Caio' } as BaseDados['pessoas'][number]
    atual = { ...atual, pessoas: [...atual.pessoas, outro] }
    const entrada = { pessoaId: 'pe1', valorMensal: 1500, inicio: '2026-12-10', fim: '2027-03-10', observacao: ' novo ' }
    const editado = aceita(editarContratoServico(atual, admin.id, contrato.id, entrada, relogio)).base.contratosServico[0]!
    expect(editado.parcelas.map((p) => [p.rotulo, p.valor, p.data])).toEqual([['Mês 1', 1000, '2026-12-10'], ['Mês 2', 1500, '2027-01-10'], ['Mês 3', 1500, '2027-02-10'], ['Mês 4', 1500, '2027-03-10']])
    expect(editado).toMatchObject({ valor: 5500, valorMensal: 1500, observacao: 'novo' })
    expect(editado.parcelas[0]!.id).toBe(contrato.parcelas[0]!.id)
    expect(editarContratoServico(atual, admin.id, contrato.id, { ...entrada, pessoaId: 'pe3' }, relogio).ok).toBe(false)
    expect(editarContratoServico(atual, admin.id, contrato.id, { ...entrada, fim: '2026-12-09' }, relogio).ok).toBe(false)
    const semPagamento = aceita(salvarContratoServico(base, admin.id, 'obra-1', { funcao: 'engenheiro', pessoaId: 'pe1', valorMensal: 1000, inicio: '2026-12-10', fim: '2026-12-10', observacao: '' }, relogio)).base
    const trocado = aceita(editarContratoServico({ ...semPagamento, pessoas: [...semPagamento.pessoas, outro] }, admin.id, semPagamento.contratosServico[0]!.id, { ...entrada, pessoaId: 'pe3', fim: '2026-12-10' }, relogio))
    expect(trocado.base.contratosServico[0]!.pessoaId).toBe('pe3')
  })
})
