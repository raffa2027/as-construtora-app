import { percentuaisAnteriores } from '@/domain/avanco'
import { formatarDataIso } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import type { Resultado } from '@/domain/operacoes'
import { podeEncerrarObra } from '@/domain/permissoes'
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
