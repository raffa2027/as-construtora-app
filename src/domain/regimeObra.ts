import type { Resultado } from '@/domain/operacoes'
import { interpretarData } from '@/domain/datas'
import { cnpjValido, formatarCnpj } from '@/domain/pessoa'
import type { BaseDados, CnpjDaObra, RegimeDaObra, SituacaoCnpjDaObra } from '@/domain/tipos'

/**
 * Regime da obra: venda convencional, RET (Minha Casa Minha Vida, com CNPJ de filial só para a obra) ou SPE (empresa própria).
 * Nos dois últimos a obra tem CNPJ dedicado, que é encerrado (filial) ou baixado (SPE) quando a obra acaba.
 * A alíquota do RET (1% ou 4%, conforme a renda do comprador) não fica na obra: é escolhida em cada venda.
 * São dados fiscais: só o administrador vê e altera.
 */

export const ROTULO_REGIME: Record<RegimeDaObra, string> = { convencional: 'Venda convencional', ret: 'RET (Minha Casa Minha Vida)', spe: 'SPE' }
export const OPCOES_REGIME = (Object.keys(ROTULO_REGIME) as RegimeDaObra[]).map((valor) => ({ valor, rotulo: ROTULO_REGIME[valor] }))

export const SO_ADMIN_REGIME = 'Só o administrador vê e altera o regime e o CNPJ da obra.'

export const temCnpjProprio = (regime: RegimeDaObra | null | undefined): boolean => regime === 'ret' || regime === 'spe'

/** O que a obra abre e depois fecha: filial no RET, SPE no outro. */
export const nomeDoCnpj = (regime: RegimeDaObra | null | undefined): string => (regime === 'spe' ? 'SPE' : 'filial')

export function rotuloDaSituacao(regime: RegimeDaObra | null | undefined, situacao: SituacaoCnpjDaObra): string {
  if (situacao === 'em_abertura') return 'Em abertura'
  if (situacao === 'ativo') return 'Ativo'
  return regime === 'spe' ? 'Baixado' : 'Encerrado'
}

export const opcoesDeSituacao = (regime: RegimeDaObra | null | undefined) =>
  (['em_abertura', 'ativo', 'encerrado'] as SituacaoCnpjDaObra[]).map((valor) => ({ valor, rotulo: rotuloDaSituacao(regime, valor) }))

export type EntradaRegime = {
  regime: RegimeDaObra | null
  cnpj: string
  razaoSocial: string
  situacao: SituacaoCnpjDaObra
  abertoEm: string
  encerradoEm: string
}

export function entradaDoRegime(obra: { regime?: RegimeDaObra; cnpjDaObra?: CnpjDaObra } | undefined, formatarData: (iso: string | null | undefined) => string): EntradaRegime {
  return {
    regime: obra?.regime ?? null,
    cnpj: obra?.cnpjDaObra?.cnpj ?? '',
    razaoSocial: obra?.cnpjDaObra?.razaoSocial ?? '',
    situacao: obra?.cnpjDaObra?.situacao ?? 'em_abertura',
    abertoEm: formatarData(obra?.cnpjDaObra?.abertoEm),
    encerradoEm: formatarData(obra?.cnpjDaObra?.encerradoEm),
  }
}

export function salvarRegimeDaObra(base: BaseDados, autorId: string, obraId: string, entrada: EntradaRegime): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor?.administradorGeral) return { ok: false, erro: SO_ADMIN_REGIME }
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (!entrada.regime) return { ok: false, erro: 'Escolha o regime da obra.', erros: { regime: 'Escolha o regime.' } }
  let cnpjDaObra: CnpjDaObra | undefined
  if (temCnpjProprio(entrada.regime)) {
    const erros: Record<string, string> = {}
    if (entrada.cnpj.trim() ? !cnpjValido(entrada.cnpj) : entrada.situacao !== 'em_abertura') erros.cnpj = entrada.cnpj.trim() ? 'CNPJ inválido.' : 'Informe o CNPJ.'
    if (!entrada.razaoSocial.trim() && entrada.situacao !== 'em_abertura') erros.razaoSocial = 'Informe a razão social.'
    const aberto = interpretarData(entrada.abertoEm)
    const encerrado = interpretarData(entrada.encerradoEm)
    if (aberto === 'invalida') erros.abertoEm = 'Use dia/mês/ano.'
    if (encerrado === 'invalida') erros.encerradoEm = 'Use dia/mês/ano.'
    if (entrada.situacao === 'encerrado' && !encerrado) erros.encerradoEm = entrada.regime === 'spe' ? 'Informe a data da baixa.' : 'Informe a data do encerramento.'
    if (typeof aberto === 'string' && aberto !== 'invalida' && typeof encerrado === 'string' && encerrado !== 'invalida' && encerrado < aberto) erros.encerradoEm = 'O encerramento não pode ser antes da abertura.'
    if (Object.keys(erros).length) return { ok: false, erro: 'Revise o CNPJ da obra.', erros }
    cnpjDaObra = {
      cnpj: entrada.cnpj.trim() ? formatarCnpj(entrada.cnpj) : '',
      razaoSocial: entrada.razaoSocial.trim(),
      situacao: entrada.situacao,
      abertoEm: aberto === 'invalida' ? null : aberto,
      encerradoEm: entrada.situacao === 'encerrado' && encerrado !== 'invalida' ? encerrado : null,
    }
  }
  const { cnpjDaObra: _antigo, ...resto } = obra
  const nova = { ...resto, regime: entrada.regime, ...(cnpjDaObra ? { cnpjDaObra } : {}) }
  return { ok: true, id: obraId, base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? nova : item)) } }
}

/** Obras já concluídas cujo CNPJ próprio ainda não foi encerrado ou baixado. Só o administrador recebe o aviso. */
export function cnpjsParaEncerrar(base: BaseDados, usuarioId: string) {
  if (!base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral) return []
  return base.obras.filter((obra) => (obra.status === 'OBRA CONCLUÍDA' || obra.status === 'EMPREENDIMENTO FINALIZADO') && temCnpjProprio(obra.regime) && obra.cnpjDaObra?.situacao !== 'encerrado')
}
