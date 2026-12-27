import { marcarBaixaDaSpe } from '@/domain/baixaDaSpe'
import { definirEmpresaDaObra } from '@/domain/empresas'
import type { Resultado } from '@/domain/operacoes'
import { interpretarData, interpretarNumero } from '@/domain/datas'
import { cnpjValido, formatarCnpj } from '@/domain/pessoa'
import type { BaseDados, CnpjDaObra, DadosFiscaisObra, RegimeDaObra, SituacaoCnpjDaObra, TipoDeEmpresa } from '@/domain/tipos'

/**
 * Regime da obra: venda convencional, RET (Minha Casa Minha Vida, com CNPJ de filial só para a obra) ou SPE (empresa própria).
 * Nos dois últimos a obra tem CNPJ dedicado, que é encerrado (filial) ou baixado (SPE) quando a obra acaba.
 * A alíquota do RET (1% ou 4%, conforme a renda do comprador) não fica na obra: é escolhida em cada venda.
 * São dados fiscais: só o administrador vê e altera.
 */

export const ROTULO_REGIME: Record<RegimeDaObra, string> = { convencional: 'Convencional', ret: 'RET (Minha Casa Minha Vida)', spe: 'SPE' }
export const OPCOES_REGIME = (Object.keys(ROTULO_REGIME) as RegimeDaObra[]).map((valor) => ({ valor, rotulo: ROTULO_REGIME[valor] }))

export const SO_ADMIN_REGIME = 'Só o administrador vê e altera o regime e o CNPJ da obra.'

/** Os dados fiscais da obra, ou nada se ainda não foram informados. */
export const dadosFiscaisDaObra = (base: Pick<BaseDados, 'dadosFiscaisObra'>, obraId: string): DadosFiscaisObra | undefined => (base.dadosFiscaisObra ?? []).find((item) => item.obraId === obraId)

/** O tipo da empresa responsável já diz o regime da obra. */
export const regimeDaEmpresa = (empresa: { tipo: TipoDeEmpresa }): RegimeDaObra => (empresa.tipo === 'SPE' ? 'spe' : empresa.tipo === 'FILIAL_RET' ? 'ret' : 'convencional')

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
  /** Imposto em % para obra que não é RET. Vazio: padrão de 6%. */
  imposto?: string
}

export const IMPOSTO_PADRAO_FORA_DO_RET = 6
export const ALIQUOTAS_DO_RET = [1, 4] as const

/** O imposto sobre o valor da Caixa: RET usa a alíquota da venda (1% ou 4%); as outras obras, o percentual da obra (padrão 6%). */
export function impostoDaVenda(dados: Pick<DadosFiscaisObra, 'regime' | 'impostoPercentual'> | undefined, aliquotaRet: 1 | 4 | undefined): { percentual: number; rotulo: string } {
  if (dados?.regime === 'ret') {
    const percentual = aliquotaRet ?? 1
    return { percentual, rotulo: `RET ${percentual}%` }
  }
  const percentual = dados?.impostoPercentual ?? IMPOSTO_PADRAO_FORA_DO_RET
  return { percentual, rotulo: `Imposto ${String(percentual).replace('.', ',')}%` }
}

export function entradaDoRegime(dados: Pick<DadosFiscaisObra, 'regime' | 'cnpjDaObra' | 'impostoPercentual'> | undefined, formatarData: (iso: string | null | undefined) => string): EntradaRegime {
  return {
    regime: dados?.regime ?? null,
    cnpj: dados?.cnpjDaObra?.cnpj ?? '',
    razaoSocial: dados?.cnpjDaObra?.razaoSocial ?? '',
    situacao: dados?.cnpjDaObra?.situacao ?? 'em_abertura',
    abertoEm: formatarData(dados?.cnpjDaObra?.abertoEm),
    encerradoEm: formatarData(dados?.cnpjDaObra?.encerradoEm),
    imposto: dados?.impostoPercentual !== undefined ? String(dados.impostoPercentual).replace('.', ',') : '',
  }
}

/** Salva o regime e passa a empresa escolhida a ser a que vende a obra. */
export function salvarRegimeComEmpresa(base: BaseDados, autorId: string, obraId: string, entrada: EntradaRegime, empresaId: string | null): Resultado {
  let salvo = salvarRegimeDaObra(base, autorId, obraId, entrada)
  if (salvo.ok && empresaId && salvo.base.obras.find((item) => item.id === obraId)?.empresaDeVendasId !== empresaId) salvo = definirEmpresaDaObra(salvo.base, autorId, obraId, empresaId)
  if (!salvo.ok) return salvo
  // Baixa registrada (ou desfeita) pela própria alteração vale como a dos botões.
  const antes = dadosFiscaisDaObra(base, obraId)
  const depois = dadosFiscaisDaObra(salvo.base, obraId)
  const era = antes?.regime === 'spe' && antes.cnpjDaObra?.situacao === 'encerrado'
  const ficou = depois?.regime === 'spe' && depois.cnpjDaObra?.situacao === 'encerrado'
  return era === ficou ? salvo : { ...salvo, base: marcarBaixaDaSpe(salvo.base, obraId, ficou ? depois.cnpjDaObra!.encerradoEm : null) }
}

export function salvarRegimeDaObra(base: BaseDados, autorId: string, obraId: string, entrada: EntradaRegime): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor?.administradorGeral) return { ok: false, erro: SO_ADMIN_REGIME }
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (!entrada.regime) return { ok: false, erro: 'Escolha a empresa responsável pela obra.', erros: { regime: 'Escolha a empresa.' } }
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
  let impostoPercentual: number | undefined
  if (entrada.regime !== 'ret' && (entrada.imposto ?? '').trim()) {
    const lido = interpretarNumero(entrada.imposto!)
    if (typeof lido !== 'number' || lido < 0 || lido > 100) return { ok: false, erro: 'Imposto: informe um percentual de 0 a 100.', erros: { imposto: 'Informe um percentual de 0 a 100.' } }
    impostoPercentual = lido
  }
  const novo: DadosFiscaisObra = { id: obraId, obraId, regime: entrada.regime, ...(cnpjDaObra ? { cnpjDaObra } : {}), ...(impostoPercentual !== undefined ? { impostoPercentual } : {}) }
  return { ok: true, id: obraId, base: { ...base, dadosFiscaisObra: [...(base.dadosFiscaisObra ?? []).filter((item) => item.obraId !== obraId), novo] } }
}

function cnpjAberto(base: BaseDados, autorId: string, obraId: string): { dados: DadosFiscaisObra; cnpj: CnpjDaObra } | string {
  if (!base.usuarios.find((item) => item.id === autorId)?.administradorGeral) return SO_ADMIN_REGIME
  const dados = dadosFiscaisDaObra(base, obraId)
  if (!dados || !temCnpjProprio(dados.regime) || !dados.cnpjDaObra) return 'Esta obra não tem CNPJ próprio cadastrado.'
  return { dados, cnpj: dados.cnpjDaObra }
}

/** Só registra o encerramento da filial (RET) ou a baixa da SPE, sem mexer no regime, no CNPJ nem na razão social. `data` em dd/mm/aaaa. */
export function encerrarCnpjDaObra(base: BaseDados, autorId: string, obraId: string, data: string): Resultado {
  const atual = cnpjAberto(base, autorId, obraId)
  if (typeof atual === 'string') return { ok: false, erro: atual }
  const { dados, cnpj } = atual
  if (cnpj.situacao === 'encerrado') return { ok: false, erro: 'Este CNPJ já está encerrado.' }
  const faltam = unidadesSemVendaConcluida(base, obraId)
  if (faltam.length) return { ok: false, erro: `Só dá para encerrar depois que todas as unidades tiverem a venda concluída. Faltam: ${faltam.join(', ')}.` }
  const dia = interpretarData(data)
  const rotulo = dados.regime === 'spe' ? 'da baixa' : 'do encerramento'
  if (!dia) return { ok: false, erro: `Informe a data ${rotulo}.`, erros: { encerradoEm: `Informe a data ${rotulo}.` } }
  if (dia === 'invalida') return { ok: false, erro: 'Use dia/mês/ano.', erros: { encerradoEm: 'Use dia/mês/ano.' } }
  if (cnpj.abertoEm && dia < cnpj.abertoEm) return { ok: false, erro: 'A data não pode ser anterior à abertura.', erros: { encerradoEm: 'A data não pode ser anterior à abertura.' } }
  const novo: DadosFiscaisObra = { ...dados, cnpjDaObra: { ...cnpj, situacao: 'encerrado', encerradoEm: dia } }
  const encerrada = { ...base, dadosFiscaisObra: [...base.dadosFiscaisObra.filter((item) => item.obraId !== obraId), novo] }
  return { ok: true, id: obraId, base: dados.regime === 'spe' ? marcarBaixaDaSpe(encerrada, obraId, dia) : encerrada }
}

/** Volta o CNPJ para ativo, para corrigir um encerramento registrado por engano. */
export function desfazerEncerramentoDoCnpj(base: BaseDados, autorId: string, obraId: string): Resultado {
  const atual = cnpjAberto(base, autorId, obraId)
  if (typeof atual === 'string') return { ok: false, erro: atual }
  const { dados, cnpj } = atual
  if (cnpj.situacao !== 'encerrado') return { ok: false, erro: 'Este CNPJ não está encerrado.' }
  const novo: DadosFiscaisObra = { ...dados, cnpjDaObra: { ...cnpj, situacao: 'ativo', encerradoEm: null } }
  const reaberta = { ...base, dadosFiscaisObra: [...base.dadosFiscaisObra.filter((item) => item.obraId !== obraId), novo] }
  return { ok: true, id: obraId, base: dados.regime === 'spe' ? marcarBaixaDaSpe(reaberta, obraId, null) : reaberta }
}

/** Unidades da obra cuja venda ainda não chegou ao fim (dinheiro recebido), no formato "bloco · número". */
export function unidadesSemVendaConcluida(base: Pick<BaseDados, 'unidades' | 'vendasUnidade'>, obraId: string): string[] {
  return base.unidades
    .filter((unidade) => unidade.obraId === obraId)
    .filter((unidade) => !base.vendasUnidade.some((venda) => venda.unidadeId === unidade.id && !venda.desistiuEm && venda.etapas.some((etapa) => etapa.chave === 'recebido')))
    .map((unidade) => [unidade.bloco, unidade.numero].filter(Boolean).join(' · '))
}

/** Todas as unidades da obra foram vendidas e a venda chegou ao fim (recebido). Obra sem unidade cadastrada não conta. */
export function todasAsVendasConcluidas(base: Pick<BaseDados, 'unidades' | 'vendasUnidade'>, obraId: string): boolean {
  const unidades = base.unidades.filter((item) => item.obraId === obraId)
  return unidades.length > 0 && unidades.every((unidade) => base.vendasUnidade.some((venda) => venda.unidadeId === unidade.id && !venda.desistiuEm && venda.etapas.some((etapa) => etapa.chave === 'recebido')))
}

/**
 * Obras com CNPJ próprio ainda não encerrado ou baixado. A filial do RET é encerrada e a SPE é baixada só depois de todas as
 * vendas, e não quando a obra termina: o aviso espera todas as unidades com venda concluída. Só o administrador recebe.
 */
export function cnpjsParaEncerrar(base: BaseDados, usuarioId: string) {
  if (!base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral) return []
  return base.obras
    .filter((obra) => (obra.status === 'OBRA CONCLUÍDA' || obra.status === 'EMPREENDIMENTO FINALIZADO') && todasAsVendasConcluidas(base, obra.id))
    .flatMap((obra) => {
      const dados = dadosFiscaisDaObra(base, obra.id)
      return dados && temCnpjProprio(dados.regime) && dados.cnpjDaObra?.situacao !== 'encerrado' ? [{ obra, dados }] : []
    })
}
