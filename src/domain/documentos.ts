import type { Documento, RevisaoDocumento, TipoDocumento } from '@/domain/tipos'
import { interpretarData } from '@/domain/datas'

export function rotuloRevisao(numero: number): string {
  return `rev. ${String(numero).padStart(2, '0')}`
}

export function revisaoVigente(revisoes: RevisaoDocumento[]): RevisaoDocumento | null {
  return revisoes.find((revisao) => revisao.vigente) ?? null
}

export function proximoNumeroRevisao(revisoes: RevisaoDocumento[]): number {
  return revisoes.reduce((maior, revisao) => Math.max(maior, revisao.numero), 0) + 1
}

/** A nova revisão passa a ser a única vigente. O histórico anterior permanece. */
export function marcarVigente(revisoes: RevisaoDocumento[], nova: RevisaoDocumento): RevisaoDocumento[] {
  return [...revisoes.map((revisao) => ({ ...revisao, vigente: false })), { ...nova, vigente: true }]
}

export function validarValidade(
  tipo: Pick<TipoDocumento, 'temValidade'>,
  validadeTexto: string,
): { ok: true; validade: string | null } | { ok: false; erro: string } {
  if (!tipo.temValidade) return { ok: true, validade: null }
  const interpretada = interpretarData(validadeTexto)
  if (interpretada === null) return { ok: false, erro: 'Informe a validade. Este tipo exige data.' }
  if (interpretada === 'invalida') return { ok: false, erro: 'Use a data no formato dia/mês/ano.' }
  return { ok: true, validade: interpretada }
}

export function validarAntecedencia(temValidade: boolean, texto: string): { ok: true; dias: number | null } | { ok: false; erro: string } {
  if (!temValidade) return { ok: true, dias: null }
  const t = texto.trim()
  if (!/^\d+$/.test(t)) return { ok: false, erro: 'Informe a antecedência do aviso em dias.' }
  return { ok: true, dias: Number(t) }
}

/** Aviso usado quando o documento vence e ninguém informou o prazo. */
export const AVISO_PADRAO_DIAS = 30

/** Com quantos dias avisar: o do próprio documento; nos antigos, o do tipo. */
export function antecedenciaDoDocumento(
  documento: Pick<Documento, 'antecedenciaDias' | 'validade'>,
  tipo: Pick<TipoDocumento, 'antecedenciaDias'> | undefined,
): number | null {
  return documento.antecedenciaDias ?? tipo?.antecedenciaDias ?? (documento.validade ? AVISO_PADRAO_DIAS : null)
}

export type SituacaoValidade =
  | { situacao: 'sem' }
  | { situacao: 'ok'; dias: number }
  | { situacao: 'avisar'; dias: number }
  | { situacao: 'vencido'; dias: number }

/** Compara a validade (aaaa-mm-dd) com hoje. "avisar" vale quando faltam até a antecedência do tipo, em dias. */
export function situacaoValidade(validade: string | null, antecedenciaDias: number | null, hoje: string): SituacaoValidade {
  if (!validade) return { situacao: 'sem' }
  const dia = 24 * 60 * 60 * 1000
  const dias = Math.round((Date.parse(`${validade.slice(0, 10)}T00:00:00Z`) - Date.parse(`${hoje.slice(0, 10)}T00:00:00Z`)) / dia)
  if (Number.isNaN(dias)) return { situacao: 'sem' }
  if (dias < 0) return { situacao: 'vencido', dias: -dias }
  if (antecedenciaDias !== null && dias <= antecedenciaDias) return { situacao: 'avisar', dias }
  return { situacao: 'ok', dias }
}

export function textoSituacaoValidade(situacao: SituacaoValidade): string {
  if (situacao.situacao === 'vencido') return `VENCIDO há ${situacao.dias} ${situacao.dias === 1 ? 'dia' : 'dias'}`
  if (situacao.situacao === 'avisar') return situacao.dias === 0 ? 'vence hoje' : `vence em ${situacao.dias} ${situacao.dias === 1 ? 'dia' : 'dias'}`
  return ''
}

/** Documento que ainda tem arquivo. Se todos os arquivos foram excluídos, ele não segura mais nada. */
export function documentoEmUso(base: { revisoes: Pick<RevisaoDocumento, 'documentoId' | 'excluida'>[] }, documentoId: string): boolean {
  return base.revisoes.some((revisao) => revisao.documentoId === documentoId && !revisao.excluida)
}
