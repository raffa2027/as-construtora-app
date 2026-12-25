import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { contaParaBaixa, contasDeContrato, desfazerPagamento, pagamentosRealizados, registrarBaixa } from '@/domain/baixa'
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

const HOJE = '2026-12-12'
const chaves = (base: BaseDados, quem: string) => contasDeContrato(base, quem, HOJE).map((item) => item.chave)
const entrada = (valor: number, data = '2026-12-10') => ({ data, valor, observacao: ' pix ', anexos: [] })

describe('baixa no Contas a pagar', () => {
  it('paga em parte e depois o resto, na data informada, sem passar do que falta', () => {
    const { base, admin } = cenario()
    const demais = registrarBaixa(base, admin, 'empreitada-c1-p2', entrada(401), relogio)
    expect(!demais.ok && demais.erros?.valor).toBe('Acima do que falta.')

    const parte = registrarBaixa(base, admin, 'empreitada-c1-p2', entrada(150), relogio)
    if (!parte.ok) throw new Error(parte.erro)
    expect(parte.base.pagamentosEmpreitada[0]).toMatchObject({ parcelaId: 'p2', valor: 150, data: '2026-12-10', observacao: 'pix' })
    expect(contaParaBaixa(parte.base, admin, 'empreitada-c1-p2', HOJE)).toMatchObject({ pago: 150, falta: 250, situacao: 'parcial' })

    const resto = registrarBaixa(parte.base, admin, 'empreitada-c1-p2', entrada(250), relogio)
    if (!resto.ok) throw new Error(resto.erro)
    expect(contaParaBaixa(resto.base, admin, 'empreitada-c1-p2', HOJE)?.situacao).toBe('paga')
    expect(registrarBaixa(resto.base, admin, 'empreitada-c1-p2', entrada(1), relogio).ok).toBe(false)

    // Os dois pagamentos aparecem como pagos, do mais novo para o mais antigo.
    const pagos = pagamentosRealizados(resto.base, admin, HOJE)
    expect(pagos.map((item) => [item.valor, item.total, item.falta, item.situacao])).toEqual([[250, 400, 0, 'Quitação'], [150, 400, 0, 'Pagamento parcial · 1º pagamento']])
    expect(pagamentosRealizados(parte.base, admin, HOJE)[0]).toMatchObject({ valor: 150, falta: 250, situacao: 'Pagamento parcial · 1º pagamento' })

    // Desfaz um pagamento por vez.
    const desfeito = desfazerPagamento(resto.base, admin, pagos[0]!.chave)
    if (!desfeito.ok) throw new Error(desfeito.erro)
    expect(contaParaBaixa(desfeito.base, admin, 'empreitada-c1-p2', HOJE)).toMatchObject({ pago: 150, falta: 250 })
  })

  it('empreitada sem parcelas vira uma conta só, que vence na data final ou na de início', () => {
    const { base, admin } = cenario()
    const semParcelas = { ...base, contratosEmpreitada: [{ ...base.contratosEmpreitada[0]!, parcelas: [] }] }
    expect(contaParaBaixa(semParcelas, admin, 'empreitada-c1-unica', HOJE)).toMatchObject({ data: '2026-12-01', falta: 1000, parcela: 'Valor do contrato', situacao: 'atrasada' })
    const comFinal = { ...semParcelas, contratosEmpreitada: [{ ...semParcelas.contratosEmpreitada[0]!, dataFim: '2026-12-30' }] }
    expect(contaParaBaixa(comFinal, admin, 'empreitada-c1-unica', HOJE)).toMatchObject({ data: '2026-12-30', situacao: 'a_pagar' })

    const pago = registrarBaixa(comFinal, admin, 'empreitada-c1-unica', entrada(1000), relogio)
    if (!pago.ok) throw new Error(pago.erro)
    expect(contaParaBaixa(pago.base, admin, 'empreitada-c1-unica', HOJE)?.situacao).toBe('paga')
    const unico = pagamentosRealizados(pago.base, admin, HOJE)[0]!
    expect(unico.situacao).toBeNull()
    const desfeito = desfazerPagamento(pago.base, admin, unico.chave)
    expect(desfeito.ok && desfeito.base.pagamentosEmpreitada).toEqual([])
  })

  it('quem não paga não vê as contas nem registra', () => {
    const { base, admin, eng } = cenario()
    expect(chaves(base, admin)).toEqual(['empreitada-c1-p1', 'empreitada-c1-p2', 'empreitada-c1-p3'])
    expect(chaves(base, eng)).toEqual([])
    expect(registrarBaixa(base, eng, 'empreitada-c1-p1', entrada(10), relogio).ok).toBe(false)
    const pago = registrarBaixa(base, admin, 'empreitada-c1-p1', entrada(10), relogio)
    if (!pago.ok) throw new Error(pago.erro)
    expect(pagamentosRealizados(pago.base, eng, HOJE)).toEqual([])
  })

  it('o alerta de parcela leva ao Contas a pagar', () => {
    const { base, adminUsuario } = cenario()
    const perfil = base.perfis.find((item) => item.id === adminUsuario.perfilId)!
    const alerta = alertasDoUsuario(base, adminUsuario, perfil, HOJE).find((item) => item.id === 'parcela-c1-p1')
    expect(alerta?.rota).toBe('/contas-a-pagar')
  })
})
