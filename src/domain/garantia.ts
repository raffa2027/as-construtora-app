import type { Resultado } from '@/domain/operacoes'
import { tituloDaUnidade, podeLancarVendas } from '@/domain/vendas'
import type { BaseDados, VendaUnidade } from '@/domain/tipos'

/** Solidez e segurança da construção (art. 618 do Código Civil). */
export const ANOS_DE_GARANTIA = 5

/** Cinco anos depois do habite-se (aaaa-mm-dd). 29/02 vence em 28/02. */
export function fimDaGarantia(habiteSe: string | null | undefined): string | null {
  if (!habiteSe) return null
  const [ano, mes, dia] = habiteSe.split('-')
  return `${Number(ano) + ANOS_DE_GARANTIA}-${mes}-${mes === '02' && dia === '29' ? '28' : dia}`
}

/** No último dia ainda vale. */
export const garantiaVencida = (fim: string, hoje: string) => hoje > fim

/** A venda já tem comprador com contrato: é quando a entrega das chaves passa a fazer sentido. */
export const vendaComContrato = (venda: VendaUnidade) => !venda.desistiuEm && venda.etapas.some((etapa) => etapa.chave === 'minuta')

/** Apartamentos vendidos da obra, com o comprador e a entrega das chaves. */
export function apartamentosVendidos(base: Pick<BaseDados, 'unidades' | 'vendasUnidade'>, obraId: string) {
  return base.unidades
    .filter((unidade) => unidade.obraId === obraId)
    .flatMap((unidade) => {
      const venda = base.vendasUnidade.find((item) => item.unidadeId === unidade.id && vendaComContrato(item))
      return venda ? [{ unidadeId: unidade.id, titulo: tituloDaUnidade(unidade), comprador: venda.cliente?.nome || venda.interessado, chavesEm: venda.chavesEm ?? null }] : []
    })
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))
}

export function definirHabiteSe(base: BaseDados, autorId: string, obraId: string, data: string | null, hoje: string): Resultado {
  if (!base.usuarios.some((item) => item.id === autorId && item.administradorGeral)) return { ok: false, erro: 'Só o administrador geral informa o habite-se.' }
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  if (data && data > hoje) return { ok: false, erro: 'A data do habite-se não pode ser no futuro.' }
  return { ok: true, id: obraId, base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, habiteSeEm: data } : item)) } }
}

export function definirEntregaDasChaves(base: BaseDados, usuarioId: string, vendaId: string, data: string | null, hoje: string): Resultado {
  const venda = base.vendasUnidade.find((item) => item.id === vendaId)
  if (!venda || !vendaComContrato(venda)) return { ok: false, erro: 'A entrega das chaves é registrada depois do contrato assinado.' }
  if (!podeLancarVendas(base, usuarioId, venda.obraId)) return { ok: false, erro: 'Seu perfil não lança vendas.' }
  if (data && data > hoje) return { ok: false, erro: 'A data da entrega não pode ser no futuro.' }
  return { ok: true, id: vendaId, base: { ...base, vendasUnidade: base.vendasUnidade.map((item) => (item.id === vendaId ? { ...item, chavesEm: data } : item)) } }
}
