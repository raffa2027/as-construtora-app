import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { avisosPadrao, planoDeAvisos } from '@/domain/avisos'
import type { AtendimentoPosObra, BaseDados } from '@/domain/tipos'

const HOJE = '2026-12-07' // segunda-feira

function cenario(situacao: AtendimentoPosObra['situacao'], data = '2026-12-01') {
  const inicial = criarBaseInicial()
  const usuario = inicial.usuarios.find((item) => item.administradorGeral)!
  const perfil = inicial.perfis.find((item) => item.id === usuario.perfilId)!
  const atendimento: AtendimentoPosObra = { id: 'at1', obraId: 'o1', data, local: 'Apto 101', pedido: 'Infiltração', feito: '', quemFez: '', situacao, fotos: [], autorId: usuario.id, autorNome: 'A', criadoEm: `${data}T10:00:00.000Z` }
  const base: BaseDados = { ...inicial, obras: [{ ...inicial.obras[0], id: 'o1', nome: 'Obra Um', status: 'OBRA CONCLUÍDA' }], atendimentosPosObra: [atendimento] }
  return { base, usuario, perfil }
}

describe('aviso de pós-obra em aberto', () => {
  it('avisa enquanto não está resolvido, e fica grave depois de 7 dias', () => {
    const recente = cenario('aberto')
    const alerta = alertasDoUsuario(recente.base, recente.usuario, recente.perfil, HOJE).find((item) => item.id === 'pos-obra-at1')
    expect(alerta?.titulo).toContain('Apto 101')
    expect(alerta?.grave).toBe(false)
    expect(alerta?.rota).toBe('/andamento/o1/pos-obra/at1')
    const velho = cenario('em_andamento', '2026-11-20')
    expect(alertasDoUsuario(velho.base, velho.usuario, velho.perfil, HOJE).find((item) => item.id === 'pos-obra-at1')?.grave).toBe(true)
  })

  it('resolvido não avisa mais, nem desligado', () => {
    const feito = cenario('resolvido')
    expect(alertasDoUsuario(feito.base, feito.usuario, feito.perfil, HOJE).some((item) => item.id === 'pos-obra-at1')).toBe(false)
    const { base, usuario, perfil } = cenario('aberto')
    const regras = avisosPadrao().regras
    const desligado = { ...base, avisos: { ...base.avisos, regras: { ...regras, posObra: { ...regras.posObra, ligado: false } } } }
    expect(alertasDoUsuario(desligado, usuario, perfil, HOJE).some((item) => item.id === 'pos-obra-at1')).toBe(false)
    expect(planoDeAvisos(desligado, usuario, perfil, HOJE, '07:00').some((aviso) => aviso.corpo.includes('Apto 101'))).toBe(false)
  })

  it('agenda um aviso por semana no celular até resolver', () => {
    const { base, usuario, perfil } = cenario('aberto')
    const datas = planoDeAvisos(base, usuario, perfil, HOJE, '07:00').filter((aviso) => aviso.corpo.includes('Apto 101')).map((aviso) => aviso.data)
    expect(datas.length).toBeGreaterThan(1)
    const feito = cenario('resolvido')
    expect(planoDeAvisos(feito.base, feito.usuario, feito.perfil, HOJE, '07:00').some((aviso) => aviso.corpo.includes('Apto 101'))).toBe(false)
  })
})
