import { etapasDaObra, somaDosPesos } from '@/domain/etapas'
import { percentualDaEtapa, subetapasDaEtapa } from '@/domain/subetapas'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, Etapa, LancamentoAvanco, Obra, Relogio } from '@/domain/tipos'

/** 1 = segunda … 7 = domingo. */
export const DIA_PADRAO_AVANCO = 5

export const NOMES_DIA = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo']

export function somarDias(data: string, dias: number): string {
  const valor = new Date(`${data}T00:00:00Z`)
  valor.setUTCDate(valor.getUTCDate() + dias)
  return valor.toISOString().slice(0, 10)
}

/** Segunda-feira da semana da data. */
export function inicioDaSemana(data: string): string {
  const diaDaSemana = new Date(`${data}T00:00:00Z`).getUTCDay()
  return somarDias(data, -((diaDaSemana + 6) % 7))
}

export function diaDoAvanco(obra: Pick<Obra, 'diaAvanco'>): number {
  return obra.diaAvanco ?? DIA_PADRAO_AVANCO
}

export function lancamentosDaObra(base: BaseDados, obraId: string): LancamentoAvanco[] {
  return base.avancos.filter((item) => item.obraId === obraId).sort((a, b) => b.semana.localeCompare(a.semana))
}

/** Percentual de cada etapa antes da semana informada: vale o último lançamento anterior. */
export function percentuaisAnteriores(base: BaseDados, obraId: string, semana: string): Record<string, number> {
  const anterior = lancamentosDaObra(base, obraId).find((item) => item.semana < semana)
  const resultado: Record<string, number> = {}
  for (const etapa of etapasDaObra(base, obraId)) {
    const lancado = anterior?.percentuais[etapa.id]
    // Sem lançamento, a etapa marcada como concluída no cronograma antes desta semana conta como 100%.
    const concluida = etapa.dataConclusao !== null && etapa.dataConclusao < semana
    const valorDaEtapa = lancado ?? (concluida ? 100 : 0)
    const subetapas = subetapasDaEtapa(etapa)
    if (!subetapas.length) {
      resultado[etapa.id] = valorDaEtapa
      continue
    }
    // Sub-etapa sem lançamento: se nenhuma da etapa foi lançada ainda, herda o percentual da etapa; se a etapa já tem sub-etapas lançadas, esta é nova e começa em 0.
    const jaLancada = subetapas.some((sub) => anterior?.percentuais[sub.id] !== undefined)
    for (const sub of subetapas) resultado[sub.id] = anterior?.percentuais[sub.id] ?? (jaLancada ? 0 : valorDaEtapa)
    resultado[etapa.id] = percentualDaEtapa(subetapas, resultado)
  }
  return resultado
}

/** Valores com que a tela da semana abre: o que já foi gravado nela, ou o anterior mais o que o cronograma concluiu. */
export function percentuaisIniciais(base: BaseDados, obraId: string, semana: string): Record<string, number> {
  const anteriores = percentuaisAnteriores(base, obraId, semana)
  const gravado = base.avancos.find((item) => item.obraId === obraId && item.semana === semana)
  if (gravado) return { ...anteriores, ...gravado.percentuais }
  const fim = somarDias(semana, 6)
  const concluidas = etapasDaObra(base, obraId).filter((etapa) => etapa.dataConclusao !== null && etapa.dataConclusao <= fim)
  return { ...anteriores, ...Object.fromEntries(concluidas.flatMap((etapa) => [etapa.id, ...subetapasDaEtapa(etapa).map((sub) => sub.id)].map((id) => [id, 100]))) }
}

/** Percentual da obra: cada etapa entra com o seu peso. */
export function avancoTotal(etapas: Pick<Etapa, 'id' | 'peso'>[], percentuais: Record<string, number>): number {
  return somaDosPesos(etapas.map((etapa) => ((etapa.peso ?? 0) * (percentuais[etapa.id] ?? 0)) / 100))
}

/** Quanto deveria estar pronto na data, em linha reta entre início e previsão. Nulo se faltar previsão. */
export function avancoPrevisto(etapas: Pick<Etapa, 'peso' | 'inicio' | 'previsaoTermino'>[], data: string): number | null {
  const comPeso = etapas.filter((etapa) => (etapa.peso ?? 0) > 0)
  if (!comPeso.length || comPeso.some((etapa) => !etapa.previsaoTermino)) return null
  const dias = (de: string, ate: string) => (Date.parse(ate) - Date.parse(de)) / 86_400_000
  return somaDosPesos(comPeso.map((etapa) => {
    const fim = etapa.previsaoTermino!
    if (data >= fim) return etapa.peso
    if (!etapa.inicio || data <= etapa.inicio) return 0
    return (etapa.peso! * dias(etapa.inicio, data)) / dias(etapa.inicio, fim)
  }))
}

export type PrazoDaEtapa = { texto: string; data: string | null; atrasada: boolean }

/** Quantos dias faltam (ou passaram) para a previsão de término da etapa. */
export function prazoDaEtapa(previsaoTermino: string | null, concluida: boolean, hoje: string): PrazoDaEtapa {
  if (concluida) return { texto: 'Concluída', data: previsaoTermino, atrasada: false }
  if (!previsaoTermino) return { texto: 'Sem previsão', data: null, atrasada: false }
  const dias = Math.round((Date.parse(previsaoTermino) - Date.parse(hoje)) / 86_400_000)
  const quantos = `${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'dia' : 'dias'}`
  if (dias < 0) return { texto: `Atrasada ${quantos}`, data: previsaoTermino, atrasada: true }
  if (dias === 0) return { texto: 'Termina hoje', data: previsaoTermino, atrasada: false }
  return { texto: `${Math.abs(dias) === 1 ? 'Falta' : 'Faltam'} ${quantos}`, data: previsaoTermino, atrasada: false }
}

export type SituacaoSemana = 'lancado' | 'aguardando' | 'hoje' | 'pendente'

/** Só obra em execução e com etapas cobra lançamento. */
export function situacaoDaSemana(base: BaseDados, obra: Obra, hoje: string): SituacaoSemana | null {
  if (obra.status !== 'EM EXECUÇÃO' || !etapasDaObra(base, obra.id).length) return null
  const semana = inicioDaSemana(hoje)
  const lancamentos = lancamentosDaObra(base, obra.id)
  if (lancamentos.some((item) => item.semana === semana)) return 'lancado'
  const anterior = somarDias(semana, -7)
  const pulouAnterior = lancamentos.length > 0 && !lancamentos.some((item) => item.semana >= anterior)
  const prazo = somarDias(semana, diaDoAvanco(obra) - 1)
  if (hoje > prazo || pulouAnterior) return 'pendente'
  return hoje === prazo ? 'hoje' : 'aguardando'
}

export const ROTULO_SITUACAO_SEMANA: Record<SituacaoSemana, string> = {
  lancado: 'Avanço lançado',
  aguardando: 'Avanço a lançar',
  hoje: 'Lançar avanço hoje',
  pendente: 'Avanço pendente',
}

/** Semanas que aceitam lançamento: a atual e a anterior, se ela ficou sem lançar ou foi lançada com atraso. */
export function semanasAbertas(base: BaseDados, obraId: string, hoje: string): string[] {
  const atual = inicioDaSemana(hoje)
  const anterior = somarDias(atual, -7)
  const gravado = lancamentosDaObra(base, obraId).find((item) => item.semana === anterior)
  return !gravado || gravado.comAtraso ? [atual, anterior] : [atual]
}

/** Semanas que dá para consultar: da primeira com lançamento (ou da anterior) até a atual. */
export function semanasParaConsulta(base: BaseDados, obraId: string, hoje: string): string[] {
  const atual = inicioDaSemana(hoje)
  let semana = somarDias(atual, -7)
  for (const item of lancamentosDaObra(base, obraId)) {
    if (item.semana < semana) semana = item.semana
  }
  const lista: string[] = []
  for (; semana <= atual; semana = somarDias(semana, 7)) lista.push(semana)
  return lista
}

export type EntradaAvanco = {
  semana: string
  percentuais: Record<string, number>
  observacao: string
  justificativa: string
  anotacoes?: Record<string, string>
}

export const LIMITE_ANOTACAO = 500

export function etapasQueDiminuiram(anteriores: Record<string, number>, novos: Record<string, number>): string[] {
  return Object.keys(novos).filter((id) => (novos[id] ?? 0) < (anteriores[id] ?? 0))
}

export function salvarAvanco(base: BaseDados, autorId: string, obraId: string, entrada: EntradaAvanco, hoje: string, relogio: Relogio): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario && base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'lancar')) {
    return { ok: false, erro: 'Seu perfil não pode lançar o avanço.' }
  }
  if (!obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  const etapas = etapasDaObra(base, obraId)
  if (!etapas.length) return { ok: false, erro: 'Cadastre as etapas no cronograma antes de lançar o avanço.' }
  if (!semanasAbertas(base, obraId, hoje).includes(entrada.semana)) return { ok: false, erro: 'Esta semana não aceita mais lançamento.' }

  const anteriores = percentuaisAnteriores(base, obraId, entrada.semana)
  const percentuais: Record<string, number> = {}
  for (const etapa of etapas) {
    const subetapas = subetapasDaEtapa(etapa)
    if (subetapas.length) {
      for (const sub of subetapas) {
        const valorSub = entrada.percentuais[sub.id] ?? anteriores[sub.id] ?? 0
        if (!Number.isInteger(valorSub) || valorSub < 0 || valorSub > 100) return { ok: false, erro: `${etapa.nome} › ${sub.nome}: informe de 0 a 100.` }
        percentuais[sub.id] = valorSub
      }
      percentuais[etapa.id] = percentualDaEtapa(subetapas, percentuais)
      continue
    }
    const valor = entrada.percentuais[etapa.id] ?? anteriores[etapa.id] ?? 0
    if (!Number.isInteger(valor) || valor < 0 || valor > 100) return { ok: false, erro: `${etapa.nome}: informe de 0 a 100.` }
    percentuais[etapa.id] = valor
  }
  const justificativa = entrada.justificativa.trim()
  if (etapasQueDiminuiram(anteriores, percentuais).length && !justificativa) {
    const erro = 'Explique por que o percentual diminuiu.'
    return { ok: false, erro, erros: { justificativa: erro } }
  }

  // Ao completar uma semana que ficou para trás, o que já foi lançado depois continua sendo o limite.
  const seguinte = lancamentosDaObra(base, obraId).filter((item) => item.semana > entrada.semana).at(-1)
  if (seguinte) {
    const acima = etapas.find((etapa) => percentuais[etapa.id]! > (seguinte.percentuais[etapa.id] ?? 100))
    if (acima) return { ok: false, erro: `${acima.nome}: a semana seguinte já foi lançada com ${seguinte.percentuais[acima.id]}%. Informe um valor até esse.` }
    for (const etapa of etapas) {
      const subAcima = subetapasDaEtapa(etapa).find((sub) => percentuais[sub.id]! > (seguinte.percentuais[sub.id] ?? 100))
      if (subAcima) return { ok: false, erro: `${etapa.nome} › ${subAcima.nome}: a semana seguinte já foi lançada com ${seguinte.percentuais[subAcima.id]}%. Informe um valor até esse.` }
    }
  }

  const existente = base.avancos.find((item) => item.obraId === obraId && item.semana === entrada.semana)
  // A anotação digitada é acrescentada ao que já foi registrado na semana, em outra linha; campo vazio mantém o que existe.
  const anotacoes: Record<string, string> = {}
  for (const etapa of etapas) {
    const bruto = (entrada.anotacoes?.[etapa.id] ?? '').trim()
    if (bruto.length > LIMITE_ANOTACAO) return { ok: false, erro: `${etapa.nome}: a anotação passa de ${LIMITE_ANOTACAO} caracteres.` }
    const nova = bruto ? bruto.charAt(0).toLocaleUpperCase('pt-BR') + bruto.slice(1) : ''
    const antiga = existente?.anotacoes?.[etapa.id] ?? ''
    const junta = [antiga, nova].filter(Boolean).join('\n')
    if (junta) anotacoes[etapa.id] = junta
  }
  const fimDaSemana = somarDias(entrada.semana, 6)
  const referencia = hoje < fimDaSemana ? hoje : fimDaSemana
  const agora = relogio.agora()
  const lancamento: LancamentoAvanco = {
    id: existente?.id ?? relogio.novoId(),
    obraId,
    semana: entrada.semana,
    percentuais,
    total: avancoTotal(etapas, percentuais),
    previsto: avancoPrevisto(etapas, referencia),
    observacao: entrada.observacao.trim(),
    justificativa,
    ...(Object.keys(anotacoes).length ? { anotacoes } : {}),
    autorId,
    autorNome: usuario.nome,
    criadoEm: existente?.criadoEm ?? agora,
    atualizadoEm: agora,
    comAtraso: existente?.comAtraso ?? hoje > fimDaSemana,
  }
  return {
    ok: true,
    id: lancamento.id,
    base: {
      ...base,
      avancos: [...base.avancos.filter((item) => item.id !== lancamento.id), lancamento],
      // O cronograma acompanha: 100% conclui a etapa, menos que isso reabre.
      etapas: base.etapas.map((etapa) => {
        if (etapa.obraId !== obraId || seguinte) return etapa
        const completa = percentuais[etapa.id] === 100
        if (completa && !etapa.dataConclusao) return { ...etapa, dataConclusao: referencia }
        if (!completa && etapa.dataConclusao) return { ...etapa, dataConclusao: null }
        return etapa
      }),
    },
  }
}

export function definirDiaDoAvanco(base: BaseDados, autorId: string, obraId: string, dia: number): Resultado {
  if (!base.usuarios.find((item) => item.id === autorId)?.administradorGeral) {
    return { ok: false, erro: 'Só o administrador geral muda o dia do avanço.' }
  }
  if (!Number.isInteger(dia) || dia < 1 || dia > 7) return { ok: false, erro: 'Escolha um dia da semana.' }
  return { ok: true, base: { ...base, obras: base.obras.map((obra) => (obra.id === obraId ? { ...obra, diaAvanco: dia } : obra)) } }
}
