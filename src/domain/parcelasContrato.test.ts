import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { avisosDeOrcamento } from '@/domain/avisosOrcamento'
import { darBaixaNaParcelaDeEmpreitada, dividirIgualmente, gerarCronograma, parcelasDeEmpreitadaParaPagar, parcelasDoContrato, parcelasEmAtencao, registrarPagamentoEmpreitada, salvarContrato, type EntradaContrato } from '@/domain/empreitadas'
import type { BaseDados, ContratoEmpreitada, Pessoa, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-12T15:30:00.000Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const adminUsuario = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const engUsuario = { ...adminUsuario, id: 'eng', nome: 'Yuri', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const emp = { ...inicial.pessoas[0]!, id: 'emp', papeis: ['EMPREITEIRO'], razaoSocial: 'João', atividadeIds: ['at-1'] } as Pessoa
  const contrato = {
    id: 'c1', obraId: 'obra-1', etapaId: 'e1', numero: 1, atividade: 'Alvenaria', atividadeId: 'at-1', detalhe: '', empreiteiroId: 'emp', valor: 1000, data: '2026-12-01',
    observacao: '', orcamentoEmpreitadaId: null, anexos: [], situacao: 'aprovado', criadoEm: '2026-12-01T10:00:00Z', criadoPorId: 'eng', criadoPorNome: 'Yuri', atualizadoEm: '2026-12-01T10:00:00Z',
    decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null, dataFim: null, concluidaEm: null, concluidaPorNome: null, avisos: [],
    parcelas: [{ id: 'p1', rotulo: 'Sinal', valor: 200, data: '2026-12-01' }, { id: 'p2', rotulo: 'Parcela 1', valor: 400, data: '2026-12-14' }, { id: 'p3', rotulo: 'Parcela 2', valor: 400, data: '2026-12-21' }],
  } as ContratoEmpreitada
  const etapa = { id: 'e1', obraId: 'obra-1', nome: 'Fundação', ordem: 1 } as unknown as BaseDados['etapas'][number]
  const obra = { ...inicial.obras[0]!, id: 'obra-1' }
  const base: BaseDados = {
    ...inicial, obras: [obra], etapas: [etapa], pessoas: [...inicial.pessoas, emp], atividadesEmpreitada: [{ id: 'at-1', nome: 'Alvenaria' }],
    usuarios: [...inicial.usuarios, engUsuario], contratosEmpreitada: [contrato],
  }
  return { base, admin: adminUsuario.id, adminUsuario, eng: 'eng', engUsuario, perfil }
}

const pagar = (base: BaseDados, quem: string, valor: number, parcelaId: string | null = null) =>
  registrarPagamentoEmpreitada(base, quem, 'obra-1', { contratoId: 'c1', data: '2026-12-12', valor, observacao: '', parcelaId }, relogio)

describe('combinado de pagamento da empreitada', () => {
  it('gera sinal e parcelas semanais, e a última absorve os centavos', () => {
    const r = gerarCronograma(1000, 100, 3, '2026-12-14', '2026-12-01')
    if (!r.ok) throw new Error(r.erro)
    expect(r.parcelas).toEqual([
      { rotulo: 'Sinal', valor: 100, data: '2026-12-01' },
      { rotulo: 'Parcela 1', valor: 300, data: '2026-12-14' },
      { rotulo: 'Parcela 2', valor: 300, data: '2026-12-21' },
      { rotulo: 'Parcela 3', valor: 300, data: '2026-12-28' },
    ])
    const centavos = gerarCronograma(100, 0, 3, '2026-12-14', '')
    if (!centavos.ok) throw new Error(centavos.erro)
    expect(centavos.parcelas.map((p) => p.valor)).toEqual([33.33, 33.33, 33.34])
    expect(gerarCronograma(1000, 0, 0, '', '').ok).toBe(false)
    expect(gerarCronograma(1000, 1000, 2, '2026-12-14', '2026-12-01').ok).toBe(false)
    expect(gerarCronograma(1000, 2000, 0, '', '2026-12-01').ok).toBe(false)
    expect(gerarCronograma(1000, 0, 3, '', '').ok).toBe(false)
    expect(gerarCronograma(1000, 0, 2, '2026-12-30', '').ok && true).toBe(true)
  })

  it('o contrato só salva se as parcelas fecharem o valor, e o engenheiro propõe junto', () => {
    const { base, eng } = cenario()
    const entrada: EntradaContrato = { etapaId: 'e1', atividadeId: 'at-1', detalhe: '', empreiteiroId: 'emp', valor: 1000, data: '2026-12-01', observacao: '', orcamentoEmpreitadaId: null }
    const errado = salvarContrato({ ...base, contratosEmpreitada: [] }, eng, 'obra-1', null, { ...entrada, parcelas: [{ rotulo: 'Sinal', valor: 200, data: '2026-12-01' }, { rotulo: 'Parcela 1', valor: 700, data: '2026-12-08' }] }, relogio)
    expect(errado.ok).toBe(false)
    expect(!errado.ok && errado.erro.replace(/\u00a0/g, ' ')).toContain('somam R$ 900,00')
    const certo = salvarContrato({ ...base, contratosEmpreitada: [] }, eng, 'obra-1', null, { ...entrada, parcelas: [{ rotulo: 'Sinal', valor: 200, data: '2026-12-01' }, { rotulo: 'Parcela 1', valor: 800, data: '2026-12-08' }] }, relogio)
    if (!certo.ok) throw new Error(certo.erro)
    expect(certo.base.contratosEmpreitada[0]).toMatchObject({ situacao: 'aguardando' })
    expect(certo.base.contratosEmpreitada[0]!.parcelas.map((p) => p.rotulo)).toEqual(['Sinal', 'Parcela 1'])
    // Sem combinado continua valendo.
    expect(salvarContrato({ ...base, contratosEmpreitada: [] }, eng, 'obra-1', null, entrada, relogio).ok).toBe(true)
  })

  it('nunca paga mais do que o contratado, e o pagamento quita a parcela escolhida', () => {
    const { base, admin, eng } = cenario()
    expect(pagar(base, eng, 100).ok).toBe(false)
    const a = pagar(base, admin, 200, 'p1')
    if (!a.ok) throw new Error(a.erro)
    expect(parcelasDoContrato(a.base, a.base.contratosEmpreitada[0]!, '2026-12-12').map((p) => p.situacao)).toEqual(['paga', 'a_pagar', 'a_pagar'])
    const b = pagar(a.base, admin, 300, 'p2')
    if (!b.ok) throw new Error(b.erro)
    expect(parcelasDoContrato(b.base, b.base.contratosEmpreitada[0]!, '2026-12-12')[1]).toMatchObject({ situacao: 'parcial', falta: 100 })
    const demais = pagar(b.base, admin, 600)
    expect(demais.ok).toBe(false)
    expect(!demais.ok && demais.erro.replace(/\u00a0/g, ' ')).toBe('Este pagamento passa do valor contratado. Saldo a pagar: R$ 500,00.')
    expect(pagar(b.base, admin, 500).ok).toBe(true)
    expect(pagar(b.base, admin, 10, 'inexistente').ok).toBe(false)
  })

  it('parcela não paga alerta o administrador: atrasada em vermelho e próxima 3 dias antes; some quando paga', () => {
    const { base, admin, adminUsuario, engUsuario, perfil } = cenario()
    expect(parcelasEmAtencao(base, admin, '2026-12-10').map((p) => p.parcela.id)).toEqual(['p1', 'p2'].slice(0, 1))
    const hoje = '2026-12-12'
    const lista = parcelasEmAtencao(base, admin, hoje)
    expect(lista.map((p) => [p.parcela.id, p.dias])).toEqual([['p1', -11], ['p2', 2]])
    const alertas = alertasDoUsuario(base, adminUsuario, base.perfis.find((p) => p.id === adminUsuario.perfilId)!, hoje).filter((a) => a.id.startsWith('parcela-'))
    expect(alertas).toHaveLength(2)
    expect(alertas[0]).toMatchObject({ grave: true, titulo: 'Parcela atrasada há 11 dias: Sinal · Contrato 1' })
    expect(alertas[1]).toMatchObject({ grave: false, titulo: 'Parcela vence em 2 dias: Parcela 1 · Contrato 1' })
    expect(alertasDoUsuario(base, engUsuario, perfil, hoje).some((a) => a.id.startsWith('parcela-'))).toBe(false)
    expect(avisosDeOrcamento(base, admin, hoje).filter((a) => a.chave.startsWith('parcela-'))).toHaveLength(2)
    const paga = pagar(base, admin, 200, 'p1')
    if (!paga.ok) throw new Error(paga.erro)
    expect(parcelasEmAtencao(paga.base, admin, hoje).map((p) => p.parcela.id)).toEqual(['p2'])
  })

  it('as parcelas aparecem em Contas a pagar só para o administrador, e a baixa quita só o que falta', () => {
    const { base, admin, eng } = cenario()
    expect(parcelasDeEmpreitadaParaPagar(base, eng, '2026-12-12')).toEqual([])
    expect(parcelasDeEmpreitadaParaPagar(base, admin, '2026-12-12').map((l) => [l.parcela.id, l.situacao])).toEqual([['p1', 'atrasada'], ['p2', 'a_pagar'], ['p3', 'a_pagar']])
    const parcial = pagar(base, admin, 150, 'p2')
    if (!parcial.ok) throw new Error(parcial.erro)
    const baixa = darBaixaNaParcelaDeEmpreitada(parcial.base, admin, 'c1', 'p2', '2026-12-12', relogio)
    if (!baixa.ok) throw new Error(baixa.erro)
    const linha = parcelasDeEmpreitadaParaPagar(baixa.base, admin, '2026-12-12').find((l) => l.parcela.id === 'p2')!
    expect(linha).toMatchObject({ situacao: 'paga', pago: 400 })
    expect(baixa.base.pagamentosEmpreitada.at(-1)!.valor).toBe(250)
    expect(darBaixaNaParcelaDeEmpreitada(baixa.base, admin, 'c1', 'p2', '2026-12-12', relogio).ok).toBe(false)
    expect(darBaixaNaParcelaDeEmpreitada(base, eng, 'c1', 'p3', '2026-12-12', relogio).ok).toBe(false)
  })

  it('divide o valor em partes iguais e a última absorve os centavos', () => {
    expect(dividirIgualmente(100, 3)).toEqual([33.33, 33.33, 33.34])
    expect(dividirIgualmente(1000, 4)).toEqual([250, 250, 250, 250])
    expect(dividirIgualmente(0, 3)).toBeNull()
    expect(dividirIgualmente(100, 0)).toBeNull()
    expect(dividirIgualmente(100, 2.5)).toBeNull()
  })
})
