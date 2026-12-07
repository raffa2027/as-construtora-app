import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { inicioDaSemana, percentuaisIniciais, salvarAvanco, somarDias } from '@/domain/avanco'
import { criarObrasDeTeste } from '@/domain/dadosDeTeste'
import { etapasDaObra } from '@/domain/etapas'
import { historicoDaEtapa } from '@/domain/historicoEtapa'
import { relogioReal } from '@/domain/operacoes'
import { adicionarSubetapa, subetapasDaEtapa } from '@/domain/subetapas'

const HOJE = '2026-12-04'
const relogio = relogioReal()

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((item) => item.administradorGeral)!.id
  const criado = criarObrasDeTeste(inicial, admin, HOJE, relogio)
  if (!criado.ok) throw new Error(criado.erro)
  return { base: criado.base, admin, obraId: criado.base.obras[0]!.id }
}

describe('histórico da etapa', () => {
  it('conta a evolução, as anotações e a conclusão das sub-etapas', () => {
    const { base, admin, obraId } = cenario()
    // A obra de teste tem a Pintura em 60%; as sub-etapas herdam esse valor.
    const pintura = etapasDaObra(base, obraId).find((item) => item.nome === 'Pintura')!
    let atual = base
    for (const nome of ['Massa', 'Tinta']) {
      const feito = adicionarSubetapa(atual, admin, pintura.id, nome, relogio)
      if (!feito.ok) throw new Error(feito.erro)
      atual = feito.base
    }
    const [massa, tinta] = subetapasDaEtapa(atual.etapas.find((item) => item.id === pintura.id)!)
    const semanaAtual = inicioDaSemana(HOJE)
    const proxima = somarDias(semanaAtual, 7)
    const lancar = (semana: string, hoje: string, mudancas: Record<string, number>, anotacoes: Record<string, string> = {}) => {
      const resultado = salvarAvanco(atual, admin, obraId, {
        semana,
        percentuais: { ...percentuaisIniciais(atual, obraId, semana), ...mudancas },
        observacao: '',
        justificativa: '',
        anotacoes,
      }, hoje, relogio)
      if (!resultado.ok) throw new Error(resultado.erro)
      atual = resultado.base
    }
    lancar(semanaAtual, HOJE, { [massa!.id]: 100, [tinta!.id]: 20 }, { [pintura.id]: 'Chuva atrasou a segunda demão.' })
    lancar(proxima, somarDias(proxima, 4), { [tinta!.id]: 100 })

    const historico = historicoDaEtapa(atual, pintura.id)!
    expect(historico.pontos.map((ponto) => ponto.percentual)).toEqual([60, 100])
    expect(historico.concluidaNaSemana).toBe(proxima)
    expect(historico.eventos).toHaveLength(2)
    expect(historico.eventos[1]!.anotacao).toBe('Chuva atrasou a segunda demão.')
    expect(historico.eventos[1]!.subetapas.map((sub) => sub.nome).sort()).toEqual(['Massa', 'Tinta'])
    expect(historico.subetapas.find((sub) => sub.nome === 'Massa')).toMatchObject({ percentual: 100, concluidaNaSemana: semanaAtual })
    expect(historico.subetapas.find((sub) => sub.nome === 'Tinta')).toMatchObject({ percentual: 100, concluidaNaSemana: proxima })
  })

  it('recusa anotação grande demais e guarda só as não vazias', () => {
    const { base, admin, obraId } = cenario()
    const etapa = etapasDaObra(base, obraId)[0]!
    const entrada = { semana: inicioDaSemana(HOJE), percentuais: percentuaisIniciais(base, obraId, inicioDaSemana(HOJE)), observacao: '', justificativa: '' }
    expect(salvarAvanco(base, admin, obraId, { ...entrada, anotacoes: { [etapa.id]: 'x'.repeat(501) } }, HOJE, relogio).ok).toBe(false)
    const ok = salvarAvanco(base, admin, obraId, { ...entrada, anotacoes: { [etapa.id]: '  Teste  ', outra: '   ' } }, HOJE, relogio)
    if (!ok.ok) throw new Error(ok.erro)
    expect(ok.base.avancos.find((item) => item.obraId === obraId && item.semana === entrada.semana)!.anotacoes).toEqual({ [etapa.id]: 'Teste' })
  })

  it('devolve nulo para etapa que não existe', () => {
    expect(historicoDaEtapa(cenario().base, 'nada')).toBeNull()
  })
})
