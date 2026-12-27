import { empresaQueMovimenta } from '@/domain/empresas'
import type { BaseDados, Empresa, Obra } from '@/domain/tipos'

/**
 * A empresa em que se está trabalhando. Cada construtora e cada SPE é separada; a filial do RET não entra na lista,
 * porque o caixa é o da matriz. É uma organização da visão, não uma trava de acesso.
 */

/** Usado enquanto nenhuma construtora foi cadastrada, para as obras sem empresa não sumirem. */
export const SEM_CONSTRUTORA = 'construtora'

type Base = Pick<BaseDados, 'empresas' | 'obras'>
export type OpcaoDeEmpresa = { valor: string; nome: string; detalhe: string }

export const nomeCurtoDaEmpresa = (empresa: Pick<Empresa, 'razaoSocial' | 'nomeAbreviado'>): string => empresa.nomeAbreviado?.trim() || empresa.razaoSocial

const porNome = (a: Empresa, b: Empresa) => nomeCurtoDaEmpresa(a).localeCompare(nomeCurtoDaEmpresa(b), 'pt-BR')

export const construtoraPrincipal = (base: Pick<BaseDados, 'empresas'>): string =>
  base.empresas.filter((item) => item.tipo === 'CONSTRUTORA' && !item.inativa).sort(porNome)[0]?.id ?? SEM_CONSTRUTORA

/** O grupo da obra: a construtora ou a SPE dela. Filial do RET vai para a matriz; obra sem empresa, para a construtora principal. */
export function grupoDaObra(base: Pick<BaseDados, 'empresas'>, obra: Pick<Obra, 'empresaDeVendasId' | 'matrizId'>): string {
  return empresaQueMovimenta(base, obra)?.id ?? construtoraPrincipal(base)
}

/** A lista do botão: construtoras e depois SPEs. Inativa só aparece se ainda tiver obra. */
export function opcoesDeEmpresa(base: Base): OpcaoDeEmpresa[] {
  const usadas = new Set(base.obras.map((obra) => grupoDaObra(base, obra)))
  const doTipo = (tipo: Empresa['tipo']) => base.empresas.filter((item) => item.tipo === tipo && (!item.inativa || usadas.has(item.id))).sort(porNome)
  const construtoras = doTipo('CONSTRUTORA').map((item) => ({ valor: item.id, nome: nomeCurtoDaEmpresa(item), detalhe: 'Construtora · inclui as filiais do RET' }))
  const spes = doTipo('SPE').map((item) => ({ valor: item.id, nome: nomeCurtoDaEmpresa(item), detalhe: 'SPE · CNPJ e contas próprios' }))
  if (base.empresas.length === 0) return []
  const semConstrutora = usadas.has(SEM_CONSTRUTORA) || construtoras.length === 0 ? [{ valor: SEM_CONSTRUTORA, nome: 'Construtora', detalhe: 'Obras sem empresa e filiais do RET' }] : []
  return [...semConstrutora, ...construtoras, ...spes]
}

/** A escolha que vale: a guardada, se ainda existir; senão a construtora principal. Vazio enquanto não houver empresa. */
export function escolhaValida(base: Base, escolha: string): string {
  const opcoes = opcoesDeEmpresa(base)
  if (opcoes.some((item) => item.valor === escolha)) return escolha
  const principal = construtoraPrincipal(base)
  return opcoes.find((item) => item.valor === principal)?.valor ?? opcoes[0]?.valor ?? ''
}

export function obrasDaEmpresa(base: Base, obras: Obra[], escolha: string): Obra[] {
  const valida = escolhaValida(base, escolha)
  // A obra de SPE baixada aparece também na matriz, que paga o pós-obra.
  const naMatriz = valida === construtoraPrincipal(base)
  return valida ? obras.filter((obra) => grupoDaObra(base, obra) === valida || (naMatriz && Boolean(obra.speBaixadaEm))) : obras
}

/** Quem compra o material: a matriz no pós-obra de SPE baixada; senão, a empresa da obra. */
export function empresaDaCompra(base: Pick<BaseDados, 'empresas'>, obra: Obra | undefined, daMatriz: boolean): Empresa | null {
  if (daMatriz && obra?.speBaixadaEm) return base.empresas.find((item) => item.id === construtoraPrincipal(base)) ?? null
  return empresaQueMovimenta(base, obra)
}

/** Para quem decide saber de qual empresa é a compra: "SPE · nome", e a matriz quando é ela que compra. Vazio sem empresa. */
export function identificacaoDaCompra(base: Pick<BaseDados, 'empresas'>, obra: Obra | undefined, daMatriz: boolean): string[] {
  const rotulo = (empresa: Empresa) => `${{ CONSTRUTORA: 'Construtora', SPE: 'SPE', FILIAL_RET: 'Filial RET' }[empresa.tipo]} · ${nomeCurtoDaEmpresa(empresa)}`
  const daObra = base.empresas.find((item) => item.id === obra?.empresaDeVendasId)
  const compra = empresaDaCompra(base, obra, daMatriz)
  if (!daObra) return []
  if (!compra || compra.id === daObra.id) return [rotulo(daObra)]
  return [rotulo(daObra), `Compra pela matriz · ${nomeCurtoDaEmpresa(compra)}`]
}

/**
 * O cadastro visto de dentro da empresa escolhida: na SPE, só ela; na construtora, ela, as filiais do RET
 * e o que não está no botão (inativa sem obra), para não ficar sem acesso.
 */
export function empresasDoCadastro(base: Base, escolha: string): { empresas: Empresa[]; podeIncluir: boolean } {
  const valida = escolhaValida(base, escolha)
  const escolhida = base.empresas.find((item) => item.id === valida)
  if (!valida) return { empresas: base.empresas, podeIncluir: true }
  if (escolhida?.tipo === 'SPE') return { empresas: [escolhida], podeIncluir: false }
  const noBotao = new Set(opcoesDeEmpresa(base).map((item) => item.valor))
  return { empresas: base.empresas.filter((item) => item.id === valida || item.tipo === 'FILIAL_RET' || !noBotao.has(item.id)), podeIncluir: true }
}

/** Os documentos da empresa escolhida (na construtora, incluem os das filiais). Os antigos são da construtora principal. */
export function documentosDaEmpresaEscolhida<T extends { empresaId?: string }>(base: Base, escolha: string, documentos: T[]): T[] {
  const valida = escolhaValida(base, escolha)
  return valida ? documentos.filter((item) => grupoDaDespesaAdministrativa(base, item.empresaId) === valida) : documentos
}

/**
 * Filtro do financeiro: a conta é de uma obra da empresa escolhida? O que não é de obra passa: já vem separado por
 * `semAdministrativoDeOutraEmpresa`.
 */
export function contaDaEmpresa(base: Base, escolha: string): (obraId: string | null | undefined) => boolean {
  const daEscolha = new Set(obrasDaEmpresa(base, base.obras, escolha).map((obra) => obra.id))
  const deOutra = new Set(base.obras.filter((obra) => !daEscolha.has(obra.id)).map((obra) => obra.id))
  return (obraId) => !obraId || !deOutra.has(obraId)
}

/**
 * De qual empresa é uma despesa administrativa (sem obra). Só construtora e SPE têm: filial não tem custo de administração.
 * Sem empresa registrada (lançamentos antigos), é da construtora principal.
 */
export function grupoDaDespesaAdministrativa(base: Pick<BaseDados, 'empresas'>, empresaId: string | null | undefined): string {
  const empresa = base.empresas.find((item) => item.id === empresaId && item.tipo !== 'FILIAL_RET')
  return empresa?.id ?? construtoraPrincipal(base)
}

/**
 * A base sem as despesas administrativas (e as contas que se repetem) das outras empresas. Só para mostrar:
 * nunca grave a partir dela, ou o que ficou de fora seria apagado.
 */
export function semAdministrativoDeOutraEmpresa(base: BaseDados, escolha: string): BaseDados {
  const valida = escolhaValida(base, escolha)
  if (!valida) return base
  const fica = (item: { obraId: string | null; empresaId?: string }) => Boolean(item.obraId) || grupoDaDespesaAdministrativa(base, item.empresaId) === valida
  return { ...base, despesas: base.despesas.filter(fica), contasRecorrentes: base.contasRecorrentes.filter(fica) }
}
