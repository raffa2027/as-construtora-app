import { situacaoValidade } from '@/domain/documentos'
import type { BaseDados, Obra, StatusEmpreendimento } from '@/domain/tipos'

const ENCERRADAS: readonly StatusEmpreendimento[] = ['OBRA CONCLUÍDA', 'EMPREENDIMENTO FINALIZADO']

/** Obra em andamento é toda obra que ainda não foi concluída nem finalizada. */
export function obraEmAndamento(obra: Pick<Obra, 'status'>): boolean {
  return !ENCERRADAS.includes(obra.status)
}

/** Paralisada primeiro, depois em execução, depois em planejamento. Dentro de cada grupo, por nome. */
export function ordenarEmAndamento(obras: Obra[]): Obra[] {
  const peso: Record<string, number> = { PARALISADA: 0, 'EM EXECUÇÃO': 1, 'EM PLANEJAMENTO': 2 }
  return obras
    .filter(obraEmAndamento)
    .sort((a, b) => (peso[a.status] ?? 3) - (peso[b.status] ?? 3) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Quantos documentos da obra estão vencidos ou perto de vencer. */
export function alertasDeDocumentos(base: BaseDados, obraId: string, hoje: string): { vencidos: number; avisar: number } {
  let vencidos = 0
  let avisar = 0
  for (const documento of base.documentos) {
    if (documento.ambito !== 'OBRA' || documento.obraId !== obraId) continue
    const tipo = base.tiposDocumento.find((item) => item.id === documento.tipoDocumentoId)
    const situacao = situacaoValidade(documento.validade, tipo?.antecedenciaDias ?? null, hoje).situacao
    if (situacao === 'vencido') vencidos += 1
    else if (situacao === 'avisar') avisar += 1
  }
  return { vencidos, avisar }
}

export function textoAlertas(alertas: { vencidos: number; avisar: number }): string {
  const partes: string[] = []
  if (alertas.vencidos > 0) partes.push(`${alertas.vencidos} ${alertas.vencidos === 1 ? 'documento vencido' : 'documentos vencidos'}`)
  if (alertas.avisar > 0) partes.push(`${alertas.avisar} ${alertas.avisar === 1 ? 'vence em breve' : 'vencem em breve'}`)
  return partes.join(' · ')
}

/** Seções do andamento que ainda vão ser construídas. Aparecem como "em breve" dentro da obra. */
export const SECOES_EM_BREVE: { id: string; titulo: string; descricao: string; etapa: number }[] = [
  { id: 'cronograma', titulo: 'Cronograma e etapas', descricao: 'Etapas da obra, prazos e responsáveis.', etapa: 2 },
  { id: 'avanco', titulo: 'Avanço da obra', descricao: 'Percentual executado por etapa, lançado pelo engenheiro.', etapa: 2 },
  { id: 'diario', titulo: 'Diário de obra', descricao: 'Registro diário do canteiro, com fotos.', etapa: 2 },
  { id: 'orcamento', titulo: 'Orçamento', descricao: 'Orçamento previsto da obra.', etapa: 2 },
  { id: 'compras', titulo: 'Compras e estoque', descricao: 'Cotações, pedidos, notas e estoque da obra.', etapa: 3 },
  { id: 'empreitadas', titulo: 'Empreitadas e contratos', descricao: 'Contratos com empreiteiros e prestadores.', etapa: 4 },
  { id: 'valores', titulo: 'Valores e pagamentos', descricao: 'Pagamentos, despesas e o que já foi desembolsado.', etapa: 4 },
]
