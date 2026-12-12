import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { avisosDeOrcamento } from '@/domain/avisosOrcamento'
import {
  alterarPrazoContrato, avisosDeContratoNaoVistos, concluirContrato, contratosComPrazoProximo, marcarAvisoDeContratoVisto, reabrirContrato, salvarContrato, textoDoPrazo,
} from '@/domain/empreitadas'
import type { BaseDados, ContratoEmpreitada, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-12T15:30:00.000Z' }

function cenario(dataFim: string | null = '2026-12-20') {
  const inicial = criarBaseInicial()
  const adminUsuario = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const engUsuario = { ...adminUsuario, id: 'eng', nome: 'Yuri', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const contrato = {
    id: 'c1', obraId: 'obra-1', etapaId: 'e1', numero: 1, atividade: 'Alvenaria', atividadeId: 'at-1', detalhe: '', empreiteiroId: 'emp', valor: 1000, data: '2026-12-01',
    observacao: '', orcamentoEmpreitadaId: null, anexos: [], situacao: 'aprovado', criadoEm: '2026-12-01T10:00:00Z', criadoPorId: 'eng', criadoPorNome: 'Yuri', atualizadoEm: '2026-12-01T10:00:00Z',
    decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null, dataFim, concluidaEm: null, concluidaPorNome: null, avisos: [], parcelas: [],
  } as ContratoEmpreitada
  const obra = { ...inicial.obras[0]!, id: 'obra-1' }
  const base: BaseDados = { ...inicial, obras: [obra], usuarios: [...inicial.usuarios, engUsuario], contratosEmpreitada: [contrato] }
  return { base, admin: adminUsuario.id, adminUsuario, eng: 'eng', engUsuario, perfil }
}

describe('prazo e conclusão da empreitada', () => {
  it('alerta do prazo: só a partir de 5 dias antes, grave depois de vencido, e some ao concluir', () => {
    const { base, eng, admin } = cenario('2026-12-20')
    expect(contratosComPrazoProximo(base, eng, '2026-12-14')).toHaveLength(0)
    expect(contratosComPrazoProximo(base, eng, '2026-12-15')).toEqual([expect.objectContaining({ dias: 5 })])
    expect(contratosComPrazoProximo(base, admin, '2026-12-15')).toHaveLength(1)
    expect(textoDoPrazo(5)).toBe('faltam 5 dias')
    expect(textoDoPrazo(1)).toBe('vence amanhã')
    expect(textoDoPrazo(0)).toBe('vence hoje')
    expect(textoDoPrazo(-3)).toBe('vencida há 3 dias')
    const concluido = concluirContrato(base, eng, 'c1', '2026-12-18', relogio)
    if (!concluido.ok) throw new Error(concluido.erro)
    expect(contratosComPrazoProximo(concluido.base, eng, '2026-12-25')).toHaveLength(0)
    // Contrato sem data final não alerta.
    expect(contratosComPrazoProximo(cenario(null).base, eng, '2026-12-25')).toHaveLength(0)
  })

  it('o engenheiro prorroga com motivo, sem limite, e o administrador recebe o alerta até marcar como visto', () => {
    const { base, eng, admin, adminUsuario, engUsuario, perfil } = cenario()
    expect(alterarPrazoContrato(base, eng, 'c1', '2026-12-30', ' ', relogio).ok).toBe(false)
    expect(alterarPrazoContrato(base, eng, 'c1', '2026-11-30', 'chuva', relogio).ok).toBe(false)
    expect(alterarPrazoContrato(base, eng, 'c1', '2026-12-20', 'chuva', relogio).ok).toBe(false)
    let atual = base
    for (const data of ['2026-12-30', '2027-01-10', '2027-01-20']) {
      const r = alterarPrazoContrato(atual, eng, 'c1', data, 'chuva', relogio)
      if (!r.ok) throw new Error(r.erro)
      atual = r.base
    }
    expect(atual.contratosEmpreitada[0]!.dataFim).toBe('2027-01-20')
    expect(atual.contratosEmpreitada[0]!.avisos[0]!.texto).toBe('Prazo alterado de 20/12/2026 para 30/12/2026. Motivo: chuva')
    expect(avisosDeContratoNaoVistos(atual, admin)).toHaveLength(3)
    expect(avisosDeContratoNaoVistos(atual, eng)).toHaveLength(0)
    const hoje = '2026-12-12'
    const alerta = alertasDoUsuario(atual, adminUsuario, atual.perfis.find((p) => p.id === adminUsuario.perfilId)!, hoje).filter((a) => a.id.startsWith('contrato-aviso'))
    expect(alerta).toHaveLength(3)
    expect(alerta[0]).toMatchObject({ titulo: 'Prazo da empreitada alterado: Contrato 1', rota: '/andamento/obra-1/mao-de-obra/contrato/c1' })
    expect(alertasDoUsuario(atual, engUsuario, perfil, hoje).some((a) => a.id.startsWith('contrato-aviso'))).toBe(false)
    expect(avisosDeOrcamento(atual, admin, hoje).some((a) => a.chave.startsWith('contrato-aviso'))).toBe(true)
    // Só o administrador marca como visto.
    const aviso = avisosDeContratoNaoVistos(atual, admin)[0]!.aviso
    expect(marcarAvisoDeContratoVisto(atual, eng, 'c1', aviso.id, relogio).ok).toBe(false)
    const visto = marcarAvisoDeContratoVisto(atual, admin, 'c1', aviso.id, relogio)
    if (!visto.ok) throw new Error(visto.erro)
    expect(avisosDeContratoNaoVistos(visto.base, admin)).toHaveLength(2)
  })

  it('o administrador mudar o prazo não gera alerta, e a nova data zera o alerta de vencida', () => {
    const { base, admin, eng } = cenario('2026-12-10')
    expect(contratosComPrazoProximo(base, eng, '2026-12-12')[0]!.dias).toBe(-2)
    const r = alterarPrazoContrato(base, admin, 'c1', '2027-01-30', 'acordo', relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(avisosDeContratoNaoVistos(r.base, admin)).toHaveLength(0)
    expect(r.base.contratosEmpreitada[0]!.avisos).toHaveLength(1)
    expect(contratosComPrazoProximo(r.base, eng, '2026-12-12')).toHaveLength(0)
  })

  it('o engenheiro conclui e o administrador é avisado; depois de concluída só o administrador mexe no prazo e reabre', () => {
    const { base, admin, eng } = cenario()
    expect(concluirContrato(base, eng, 'c1', '2026-11-01', relogio).ok).toBe(false)
    expect(concluirContrato(base, eng, 'c1', '', relogio).ok).toBe(false)
    const concluido = concluirContrato(base, eng, 'c1', '2026-12-12', relogio)
    if (!concluido.ok) throw new Error(concluido.erro)
    expect(concluido.base.contratosEmpreitada[0]).toMatchObject({ concluidaEm: '2026-12-12', concluidaPorNome: 'Yuri' })
    expect(avisosDeContratoNaoVistos(concluido.base, admin)[0]!.aviso.tipo).toBe('conclusao')
    expect(concluirContrato(concluido.base, eng, 'c1', '2026-12-12', relogio).ok).toBe(false)
    expect(alterarPrazoContrato(concluido.base, eng, 'c1', '2027-02-01', 'x', relogio).ok).toBe(false)
    expect(reabrirContrato(concluido.base, eng, 'c1', relogio).ok).toBe(false)
    const reaberto = reabrirContrato(concluido.base, admin, 'c1', relogio)
    if (!reaberto.ok) throw new Error(reaberto.erro)
    expect(reaberto.base.contratosEmpreitada[0]!.concluidaEm).toBeNull()
    expect(alterarPrazoContrato(reaberto.base, eng, 'c1', '2027-02-01', 'x', relogio).ok).toBe(true)
  })

  it('a data final é validada ao salvar o contrato', () => {
    const { base, admin } = cenario()
    const entrada = { etapaId: 'e1', atividadeId: 'at-1', detalhe: '', empreiteiroId: 'emp', valor: 1000, data: '2026-12-01', observacao: '', orcamentoEmpreitadaId: null }
    const r = salvarContrato(base, admin, 'obra-1', 'c1', { ...entrada, dataFim: '2026-11-01' }, relogio)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.erros?.dataFim).toBe('A data final não pode ser antes do início.')
  })
})
