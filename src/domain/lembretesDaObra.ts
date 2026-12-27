import { formatarDataIso } from '@/domain/datas'
import { dadosFiscaisDaObra } from '@/domain/regimeObra'
import type { BaseDados, Obra } from '@/domain/tipos'

/** Lembretes do cadastro da obra, para o administrador não esquecer o que só se muda à mão. */

export type SinalDeInicio = { texto: string; /** aaaa-mm-dd: desde quando o sinal existe. */ desde: string }

/** Obra ainda em planejamento que já dá mostras de ter começado. Vazio quando não há sinal ou quando já saiu do planejamento. */
export function sinaisDeInicio(base: BaseDados, obra: Obra, hoje: string): SinalDeInicio[] {
  if (obra.status !== 'EM PLANEJAMENTO') return []
  const sinais: SinalDeInicio[] = []
  if (obra.inicio && obra.inicio <= hoje) sinais.push({ texto: `início previsto em ${formatarDataIso(obra.inicio)}`, desde: obra.inicio })
  const primeiroDiario = base.diarios.filter((item) => item.obraId === obra.id).map((item) => item.data).sort()[0]
  if (primeiroDiario) sinais.push({ texto: 'há diário de obra', desde: primeiroDiario })
  const primeiroAvanco = base.avancos.filter((item) => item.obraId === obra.id && item.total > 0).map((item) => item.semana).sort()[0]
  if (primeiroAvanco) sinais.push({ texto: 'há avanço lançado', desde: primeiroAvanco })
  const primeiraCompra = base.pedidos.filter((item) => item.obraId === obra.id && item.situacao === 'aprovado').map((item) => (item.decididoEm ?? item.criadoEm).slice(0, 10)).sort()[0]
  if (primeiraCompra) sinais.push({ texto: 'há pedido de compra aprovado', desde: primeiraCompra })
  return sinais
}

/** O que falta no cadastro de uma obra que já saiu do planejamento: o regime, a empresa responsável ou os dois. */
export function faltaNoCadastroDaObra(base: Pick<BaseDados, 'dadosFiscaisObra'>, obra: Obra): string[] {
  if (obra.status === 'EM PLANEJAMENTO' || obra.status === 'EMPREENDIMENTO FINALIZADO') return []
  return [
    ...(dadosFiscaisDaObra(base, obra.id)?.regime ? [] : ['o regime']),
    ...(obra.empresaDeVendasId ? [] : ['a empresa responsável']),
  ]
}
