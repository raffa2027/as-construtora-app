import type { RevisaoDocumento, TipoDocumento } from '@/domain/tipos'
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
