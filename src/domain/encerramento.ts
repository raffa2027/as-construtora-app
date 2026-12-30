import { percentuaisAnteriores } from '@/domain/avanco'
import { contasDeContrato, contasNaEntrega } from '@/domain/baixa'
import { formatarDataIso } from '@/domain/datas'
import { contaAPagar, reembolsoPendente } from '@/domain/despesas'
import { dadosFiscaisDaObra, temCnpjProprio, todasAsVendasConcluidas, unidadesSemVendaConcluida } from '@/domain/regimeObra'
import { etapasDaObra } from '@/domain/etapas'
import type { Resultado } from '@/domain/operacoes'
import { pode, podeEncerrarObra } from '@/domain/permissoes'
import { subetapasDaEtapa } from '@/domain/subetapas'
import type { BaseDados, Etapa } from '@/domain/tipos'

export const SEM_PERMISSAO_ENCERRAR = 'Seu perfil não pode concluir ou reabrir esta obra.'

/** Percentual atual de uma etapa: o do último avanço lançado; sem lançamento, 100 se o cronograma a deu como concluída. */
export function percentuaisAtuais(base: BaseDados, obraId: string): Record<string, number> {
  return percentuaisAnteriores(base, obraId, '9999-12-31')
}

export type EtapaPendente = { etapa: Etapa; percentual: number; subetapas: { nome: string; percentual: number }[] }

/** Etapas que ainda não estão em 100%. É o que impede a obra de ser concluída. */
export function etapasPendentes(base: BaseDados, obraId: string): EtapaPendente[] {
  const percentuais = percentuaisAtuais(base, obraId)
  return etapasDaObra(base, obraId)
    .map((etapa) => ({
      etapa,
      percentual: percentuais[etapa.id] ?? 0,
      subetapas: subetapasDaEtapa(etapa)
        .map((sub) => ({ nome: sub.nome, percentual: percentuais[sub.id] ?? 0 }))
        .filter((sub) => sub.percentual < 100),
    }))
    .filter((item) => item.percentual < 100)
}

/** "Fundação 60% (faltam: Concretagem 0%)". */
export function textoSubetapasPendentes(item: EtapaPendente): string {
  return item.subetapas.map((sub) => `${sub.nome} ${sub.percentual}%`).join(', ')
}

export function textoEtapasPendentes(pendentes: EtapaPendente[]): string {
  return pendentes.map((item) => {
    const nome = `${item.etapa.bloco ? `${item.etapa.nome} (${item.etapa.bloco})` : item.etapa.nome} ${Math.round(item.percentual * 100) / 100}%`
    return item.subetapas.length ? `${nome} (faltam: ${textoSubetapasPendentes(item)})` : nome
  }).join(', ')
}

/** Conclui a obra: só com todas as etapas em 100%. A data de término é a de hoje. */
export function concluirObra(base: BaseDados, autorId: string, obraId: string, hoje: string): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  if (!usuario || !perfil || !podeEncerrarObra(usuario, perfil, base, obraId, 'obra_concluida')) return { ok: false, erro: SEM_PERMISSAO_ENCERRAR }
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (obra.status === 'OBRA CONCLUÍDA' || obra.status === 'EMPREENDIMENTO FINALIZADO') return { ok: false, erro: 'Esta obra já foi concluída.' }
  if (etapasDaObra(base, obraId).length === 0) return { ok: false, erro: 'Cadastre as etapas da obra antes de concluí-la.' }
  const pendentes = etapasPendentes(base, obraId)
  if (pendentes.length) return { ok: false, erro: `Há etapas que não estão em 100%: ${textoEtapasPendentes(pendentes)}. Conclua-as no avanço semanal e tente de novo.` }
  return {
    ok: true,
    id: obraId,
    base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, status: 'OBRA CONCLUÍDA' as const, dataRealTermino: hoje } : item)) },
  }
}

/** Reabre uma obra concluída, com motivo. O motivo e a data ficam anotados nas observações da obra. */
export function reabrirObra(base: BaseDados, autorId: string, obraId: string, motivo: string, hoje: string): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  if (!usuario || !perfil || !podeEncerrarObra(usuario, perfil, base, obraId, 'obra_concluida')) return { ok: false, erro: SEM_PERMISSAO_ENCERRAR }
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (obra.status !== 'OBRA CONCLUÍDA') return { ok: false, erro: 'Só uma obra concluída pode ser reaberta. Empreendimento finalizado não reabre por aqui.' }
  const texto = motivo.trim()
  if (texto.length < 5) return { ok: false, erro: 'Explique o motivo da reabertura.', erros: { motivo: 'Explique o motivo da reabertura.' } }
  const anotacao = `Reaberta em ${formatarDataIso(hoje)} por ${usuario.nome}: ${texto}`
  return {
    ok: true,
    id: obraId,
    base: {
      ...base,
      obras: base.obras.map((item) => (item.id === obraId
        ? { ...item, status: 'EM EXECUÇÃO' as const, dataRealTermino: null, observacoes: item.observacoes ? `${item.observacoes}\n${anotacao}` : anotacao }
        : item)),
    },
  }
}

const SEM_PERMISSAO_FINALIZAR = 'Seu perfil não pode finalizar ou reabrir este empreendimento.'

/** Só o administrador, ou quem recebeu a permissão e também enxerga o que precisa ser conferido: contas e vendas. */
export function podeFinalizarEmpreendimento(base: BaseDados, usuarioId: string, obraId: string): boolean {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  if (!usuario || !perfil || !podeEncerrarObra(usuario, perfil, base, obraId, 'empreendimento_finalizado')) return false
  if (usuario.administradorGeral) return true
  const tem = (modulo: 'obras' | 'contas_pagar' | 'vendas', acao: 'ver' | 'lancar') => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, acao)
  return tem('obras', 'lancar') && tem('contas_pagar', 'ver') && tem('vendas', 'ver')
}

/** O que ainda impede a finalização. Lista vazia: pode finalizar. */
export function pendenciasParaFinalizar(base: BaseDados, obraId: string, hoje: string): string[] {
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return ['Obra não encontrada.']
  const pendencias: string[] = []
  if (obra.status !== 'OBRA CONCLUÍDA') pendencias.push('A obra ainda não foi concluída.')
  // Sem apartamentos cadastrados (serviço para terceiros), não há vendas a exigir.
  if (base.unidades.some((item) => item.obraId === obraId) && !todasAsVendasConcluidas(base, obraId)) {
    pendencias.push(`Há apartamentos sem venda concluída: ${unidadesSemVendaConcluida(base, obraId).join(', ')}.`)
  }
  // As contas são conferidas pelo olhar do administrador geral, que vê todas.
  const dono = base.usuarios.find((item) => item.administradorGeral)?.id ?? ''
  const contratos = [...contasDeContrato(base, dono, hoje).filter((item) => item.situacao !== 'paga'), ...contasNaEntrega(base, dono)].filter((item) => item.obraId === obraId).length
  const contas = contratos + base.despesas.filter((item) => item.obraId === obraId && contaAPagar(item)).length
  const reembolsos = base.despesas.filter((item) => item.obraId === obraId && reembolsoPendente(item)).length
  if (contas) pendencias.push(`Há ${contas} ${contas === 1 ? 'conta a pagar em aberto' : 'contas a pagar em aberto'} desta obra.`)
  if (reembolsos) pendencias.push(`Há ${reembolsos} ${reembolsos === 1 ? 'reembolso pendente' : 'reembolsos pendentes'} desta obra.`)
  return pendencias
}

/** O CNPJ próprio aberto não impede a finalização (a baixa demora): só é avisado. */
export function avisoDeCnpjAberto(base: BaseDados, obraId: string): string | null {
  const dados = dadosFiscaisDaObra(base, obraId)
  if (!dados || !temCnpjProprio(dados.regime) || dados.cnpjDaObra?.situacao === 'encerrado') return null
  return 'O CNPJ próprio desta obra ainda não consta como encerrado.'
}

export function finalizarEmpreendimento(base: BaseDados, autorId: string, obraId: string, hoje: string): Resultado {
  if (!podeFinalizarEmpreendimento(base, autorId, obraId)) return { ok: false, erro: SEM_PERMISSAO_FINALIZAR }
  const pendencias = pendenciasParaFinalizar(base, obraId, hoje)
  if (pendencias.length) return { ok: false, erro: pendencias.join(' ') }
  return {
    ok: true,
    id: obraId,
    base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, status: 'EMPREENDIMENTO FINALIZADO' as const, dataFinalizacaoEmpreendimento: hoje } : item)) },
  }
}

/** Volta para obra concluída, com o motivo anotado nas observações. */
export function reabrirEmpreendimento(base: BaseDados, autorId: string, obraId: string, motivo: string, hoje: string): Resultado {
  if (!podeFinalizarEmpreendimento(base, autorId, obraId)) return { ok: false, erro: SEM_PERMISSAO_FINALIZAR }
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra || obra.status !== 'EMPREENDIMENTO FINALIZADO') return { ok: false, erro: 'Este empreendimento não está finalizado.' }
  const texto = motivo.trim()
  if (texto.length < 5) return { ok: false, erro: 'Explique o motivo da reabertura.', erros: { motivo: 'Explique o motivo da reabertura.' } }
  const anotacao = `Empreendimento reaberto em ${formatarDataIso(hoje)} por ${base.usuarios.find((item) => item.id === autorId)?.nome ?? ''}: ${texto}`
  return {
    ok: true,
    id: obraId,
    base: {
      ...base,
      obras: base.obras.map((item) => (item.id === obraId
        ? { ...item, status: 'OBRA CONCLUÍDA' as const, dataFinalizacaoEmpreendimento: null, observacoes: item.observacoes ? `${item.observacoes}\n${anotacao}` : anotacao }
        : item)),
    },
  }
}
