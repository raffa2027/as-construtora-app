import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { avisosPadrao, planoDeAvisos } from '@/domain/avisos'
import { somarDias } from '@/domain/avanco'
import { criarObrasDeTeste } from '@/domain/dadosDeTeste'
import { etapasDaObra } from '@/domain/etapas'
import { relogioReal } from '@/domain/operacoes'
import type { BaseDados } from '@/domain/tipos'

const HOJE = '2026-12-07' // segunda-feira

function cenario(previsao: string, concluida = false) {
  const inicial = criarBaseInicial()
  const adminId = inicial.usuarios.find((item) => item.administradorGeral)!.id
  const criado = criarObrasDeTeste(inicial, adminId, HOJE, relogioReal())
  if (!criado.ok) throw new Error(criado.erro)
  const obra = criado.base.obras[0]!
  const etapa = etapasDaObra(criado.base, obra.id).find((item) => item.nome === 'Pintura')!
  const base: BaseDados = {
    ...criado.base,
    etapas: criado.base.etapas.map((item) => (item.id === etapa.id ? { ...item, previsaoTermino: previsao, dataConclusao: concluida ? previsao : null } : item)),
  }
  const usuario = base.usuarios.find((item) => item.id === adminId)!
  const perfil = base.perfis.find((item) => item.id === usuario.perfilId)!
  return { base, usuario, perfil, obra }
}

describe('avisos de prazo da etapa', () => {
  it('agenda o aviso 3 dias antes, o do dia seguinte ao prazo e os semanais', () => {
    const previsao = somarDias(HOJE, 10)
    const { base, usuario, perfil } = cenario(previsao)
    const plano = planoDeAvisos(base, usuario, perfil, HOJE, '07:00')
    const prazo = plano.filter((aviso) => aviso.titulo.startsWith('Etapa perto do prazo'))
    expect(prazo.map((aviso) => aviso.data)).toEqual([somarDias(previsao, -3)])
    expect(prazo[0]!.corpo).toContain('Pintura')
    const atrasada = plano.filter((aviso) => aviso.titulo === 'Etapa atrasada').map((aviso) => aviso.data)
    expect(atrasada[0]).toBe(somarDias(previsao, 1))
    expect(atrasada.length).toBeGreaterThan(1)
  })

  it('etapa concluída não avisa, e aviso desligado também não', () => {
    const feito = cenario(somarDias(HOJE, 10), true)
    expect(planoDeAvisos(feito.base, feito.usuario, feito.perfil, HOJE, '07:00').some((aviso) => aviso.corpo.includes('Pintura'))).toBe(false)
    const { base, usuario, perfil } = cenario(somarDias(HOJE, 10))
    const regras = avisosPadrao().regras
    const semAviso = { ...base, avisos: { ...base.avisos, regras: { ...regras, etapaPrazo: { ...regras.etapaPrazo, ligado: false }, etapaAtrasada: { ...regras.etapaAtrasada, ligado: false } } } }
    expect(planoDeAvisos(semAviso, usuario, perfil, HOJE, '07:00').some((aviso) => aviso.corpo.includes('Pintura'))).toBe(false)
  })

  it('a lista de alertas mostra a etapa perto do prazo e a atrasada', () => {
    const perto = cenario(somarDias(HOJE, 2))
    expect(alertasDoUsuario(perto.base, perto.usuario, perto.perfil, HOJE).some((alerta) => alerta.titulo === 'Etapa perto do prazo: Pintura')).toBe(true)
    const longe = cenario(somarDias(HOJE, 30))
    expect(alertasDoUsuario(longe.base, longe.usuario, longe.perfil, HOJE).some((alerta) => alerta.titulo.includes('Pintura'))).toBe(false)
    const atrasada = cenario(somarDias(HOJE, -2))
    expect(alertasDoUsuario(atrasada.base, atrasada.usuario, atrasada.perfil, HOJE).some((alerta) => alerta.titulo === 'Etapa atrasada: Pintura')).toBe(true)
  })

  it('dados antigos, sem as regras novas, usam o padrão', () => {
    const { base, usuario, perfil } = cenario(somarDias(HOJE, 10))
    const antigas = { nenhumaVisita: base.avisos.regras.nenhumaVisita, faltamVisitas: base.avisos.regras.faltamVisitas, abaixoDaMeta: base.avisos.regras.abaixoDaMeta, avanco: base.avisos.regras.avanco }
    const velho = { ...base, avisos: { ...base.avisos, regras: antigas as unknown as typeof base.avisos.regras } }
    expect(() => alertasDoUsuario(velho, usuario, perfil, HOJE)).not.toThrow()
    expect(planoDeAvisos(velho, usuario, perfil, HOJE, '07:00').some((aviso) => aviso.titulo.startsWith('Etapa perto do prazo'))).toBe(true)
  })
})
