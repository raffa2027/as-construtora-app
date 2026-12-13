import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import {
  anexarAoPagamento, avisosDeContratoNaoVistos, pagamentosSemComprovante, parcelasDoContrato, reajustarCombinado, registrarPagamentoEmpreitada, removerAnexoDoPagamento,
} from '@/domain/empreitadas'
import { filtrarPagamentos, pagamentosDaObra } from '@/domain/pagamentosObra'
import type { ArquivoRevisao, BaseDados, ContratoEmpreitada, Pessoa, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-12T15:30:00.000Z' }
const arquivo = { nomeArquivo: 'comprovante.pdf', tipo: 'application/pdf', caminho: 'file:///x.pdf' } as unknown as ArquivoRevisao

function cenario() {
  const inicial = criarBaseInicial()
  const adminUsuario = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const engUsuario = { ...adminUsuario, id: 'eng', nome: 'Yuri', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const emp = { ...inicial.pessoas[0]!, id: 'emp', papeis: ['EMPREITEIRO'], razaoSocial: 'João', atividadeIds: ['at-1'] } as Pessoa
  const contrato = {
    id: 'c1', obraId: 'obra-1', etapaId: 'e1', numero: 1, atividade: 'Alvenaria', atividadeId: 'at-1', detalhe: '', empreiteiroId: 'emp', valor: 1000, data: '2026-12-01',
    observacao: '', orcamentoEmpreitadaId: null, anexos: [], situacao: 'aprovado', criadoEm: '2026-12-01T10:00:00Z', criadoPorId: 'eng', criadoPorNome: 'Yuri', atualizadoEm: '2026-12-01T10:00:00Z',
    decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null, dataFim: '2026-12-31', concluidaEm: null, concluidaPorNome: null, avisos: [],
    parcelas: [{ id: 'p1', rotulo: 'Sinal', valor: 200, data: '2026-12-01' }, { id: 'p2', rotulo: 'Parcela 1', valor: 400, data: '2026-12-14' }, { id: 'p3', rotulo: 'Parcela 2', valor: 400, data: '2026-12-21' }],
  } as ContratoEmpreitada
  const etapa = { id: 'e1', obraId: 'obra-1', nome: 'Fundação', ordem: 1 } as unknown as BaseDados['etapas'][number]
  const base: BaseDados = {
    ...inicial, obras: [{ ...inicial.obras[0]!, id: 'obra-1' }], etapas: [etapa], pessoas: [...inicial.pessoas, emp], atividadesEmpreitada: [{ id: 'at-1', nome: 'Alvenaria' }],
    usuarios: [...inicial.usuarios, engUsuario], contratosEmpreitada: [contrato],
  }
  return { base, admin: adminUsuario.id, adminUsuario, eng: 'eng', engUsuario, perfil }
}

const pagar = (base: BaseDados, valor: number, parcelaId: string | null, anexos: ArquivoRevisao[] = []) =>
  registrarPagamentoEmpreitada(base, cenario().admin, 'obra-1', { contratoId: 'c1', data: '2026-12-12', valor, observacao: '', parcelaId, anexos }, relogio)

describe('comprovante do pagamento', () => {
  it('pagamento sem comprovante alerta o administrador até anexar; só o administrador anexa e remove', () => {
    const { base, admin, adminUsuario, eng, engUsuario, perfil } = cenario()
    const p = pagar(base, 200, 'p1')
    if (!p.ok) throw new Error(p.erro)
    expect(pagamentosSemComprovante(p.base, admin)).toHaveLength(1)
    expect(pagamentosSemComprovante(p.base, eng)).toHaveLength(0)
    const alerta = alertasDoUsuario(p.base, adminUsuario, p.base.perfis.find((x) => x.id === adminUsuario.perfilId)!, '2026-12-12').find((a) => a.id.startsWith('pagamento-sem-comprovante'))
    expect(alerta).toMatchObject({ grave: true, titulo: 'Pagamento sem comprovante: Contrato 1' })
    expect(alertasDoUsuario(p.base, engUsuario, perfil, '2026-12-12').some((a) => a.id.startsWith('pagamento-sem-comprovante'))).toBe(false)
    expect(anexarAoPagamento(p.base, eng, p.id!, [arquivo], relogio).ok).toBe(false)
    expect(anexarAoPagamento(p.base, admin, p.id!, [], relogio).ok).toBe(false)
    const com = anexarAoPagamento(p.base, admin, p.id!, [arquivo], relogio)
    if (!com.ok) throw new Error(com.erro)
    expect(pagamentosSemComprovante(com.base, admin)).toHaveLength(0)
    const anexoId = com.base.pagamentosEmpreitada[0]!.anexos[0]!.id
    expect(removerAnexoDoPagamento(com.base, eng, p.id!, anexoId).ok).toBe(false)
    expect(removerAnexoDoPagamento(com.base, admin, p.id!, anexoId).ok).toBe(true)
    // Já nasce com comprovante quando anexado no registro.
    const direto = pagar(base, 200, 'p1', [arquivo])
    if (!direto.ok) throw new Error(direto.erro)
    expect(pagamentosSemComprovante(direto.base, admin)).toHaveLength(0)
  })

  it('lista os pagamentos da obra e filtra por comprovante, texto, etapa e período', () => {
    const { base } = cenario()
    const a = pagar(base, 200, 'p1', [arquivo])
    if (!a.ok) throw new Error(a.erro)
    const b = pagar(a.base, 100, 'p2')
    if (!b.ok) throw new Error(b.erro)
    const todos = pagamentosDaObra(b.base, 'obra-1')
    expect(todos).toHaveLength(2)
    const vazio = { comprovante: 'todos' as const, busca: '', etapaId: '', de: '', ate: '' }
    expect(filtrarPagamentos(todos, { ...vazio, comprovante: 'sem' }).map((x) => x.parcela)).toEqual(['Parcela 1'])
    expect(filtrarPagamentos(todos, { ...vazio, comprovante: 'com' }).map((x) => x.parcela)).toEqual(['Sinal'])
    expect(filtrarPagamentos(todos, { ...vazio, busca: 'joao sinal' })).toHaveLength(1)
    expect(filtrarPagamentos(todos, { ...vazio, busca: 'alvenaria' })).toHaveLength(2)
    expect(filtrarPagamentos(todos, { ...vazio, etapaId: 'outra' })).toHaveLength(0)
    expect(filtrarPagamentos(todos, { ...vazio, de: '2026-12-13' })).toHaveLength(0)
  })
})

describe('reajuste do combinado', () => {
  const novas = (p2: { valor: number; data: string }, p3: { valor: number; data: string }) => [
    { id: 'p1', rotulo: 'Sinal', valor: 200, data: '2026-12-01' }, { id: 'p2', rotulo: 'Parcela 1', ...p2 }, { id: 'p3', rotulo: 'Parcela 2', ...p3 },
  ]

  it('o engenheiro reajusta parcelas não pagas com motivo, a soma fecha e o administrador recebe um alerta só', () => {
    const { base, admin, eng } = cenario()
    const ok = reajustarCombinado(base, eng, 'c1', { parcelas: novas({ valor: 500, data: '2026-12-16' }, { valor: 300, data: '2026-12-21' }), dataFim: '2027-01-10' }, 'chuva', relogio)
    if (!ok.ok) throw new Error(ok.erro)
    expect(ok.base.contratosEmpreitada[0]!.parcelas[1]).toMatchObject({ valor: 500, data: '2026-12-16' })
    expect(ok.base.contratosEmpreitada[0]!.dataFim).toBe('2027-01-10')
    const avisos = avisosDeContratoNaoVistos(ok.base, admin)
    expect(avisos).toHaveLength(1)
    expect(avisos[0]!.aviso.tipo).toBe('cronograma')
    const texto = avisos[0]!.aviso.texto.replace(/ /g, ' ')
    expect(texto).toContain('Parcela 1: data de 14/12/2026 para 16/12/2026')
    expect(texto).toContain('Parcela 1: valor de R$ 400,00 para R$ 500,00')
    expect(texto).toContain('prazo de 31/12/2026 para 10/01/2027')
    expect(texto).toContain('Motivo: chuva')
    expect(reajustarCombinado(base, eng, 'c1', { parcelas: novas({ valor: 500, data: '2026-12-16' }, { valor: 400, data: '2026-12-21' }) }, 'chuva', relogio).ok).toBe(false)
    expect(reajustarCombinado(base, eng, 'c1', { parcelas: novas({ valor: 500, data: '2026-12-16' }, { valor: 300, data: '2026-12-21' }) }, ' ', relogio).ok).toBe(false)
    expect(reajustarCombinado(base, eng, 'c1', { parcelas: novas({ valor: 400, data: '2026-12-14' }, { valor: 400, data: '2026-12-21' }) }, 'x', relogio).ok).toBe(false)
    // O administrador reajustar não gera alerta.
    const doAdmin = reajustarCombinado(base, admin, 'c1', { parcelas: novas({ valor: 500, data: '2026-12-16' }, { valor: 300, data: '2026-12-21' }) }, 'acordo', relogio)
    if (!doAdmin.ok) throw new Error(doAdmin.erro)
    expect(avisosDeContratoNaoVistos(doAdmin.base, admin)).toHaveLength(0)
  })

  it('parcela com pagamento não muda, e depois de concluída só o administrador reajusta', () => {
    const { base, admin, eng } = cenario()
    const p = pagar(base, 200, 'p1')
    if (!p.ok) throw new Error(p.erro)
    const mexeNoSinal = [{ id: 'p1', rotulo: 'Sinal', valor: 100, data: '2026-12-01' }, { id: 'p2', rotulo: 'Parcela 1', valor: 500, data: '2026-12-14' }, { id: 'p3', rotulo: 'Parcela 2', valor: 400, data: '2026-12-21' }]
    const recusado = reajustarCombinado(p.base, eng, 'c1', { parcelas: mexeNoSinal }, 'x', relogio)
    expect(recusado.ok).toBe(false)
    expect(!recusado.ok && recusado.erro).toBe('Sinal já tem pagamento: não dá para alterá-la.')
    const concluido = { ...p.base, contratosEmpreitada: [{ ...p.base.contratosEmpreitada[0]!, concluidaEm: '2026-12-20', concluidaPorNome: 'Yuri' }] }
    const lista = novas({ valor: 500, data: '2026-12-16' }, { valor: 300, data: '2026-12-21' })
    expect(reajustarCombinado(concluido, eng, 'c1', { parcelas: lista }, 'x', relogio).ok).toBe(false)
    const adm = reajustarCombinado(concluido, admin, 'c1', { parcelas: lista }, 'x', relogio)
    expect(adm.ok).toBe(true)
    if (adm.ok) expect(parcelasDoContrato(adm.base, adm.base.contratosEmpreitada[0]!, '2026-12-12')[0]!.situacao).toBe('paga')
  })
})
