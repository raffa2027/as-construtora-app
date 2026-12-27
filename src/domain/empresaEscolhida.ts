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

const construtoraPrincipal = (base: Pick<BaseDados, 'empresas'>): string =>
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
  return valida ? obras.filter((obra) => grupoDaObra(base, obra) === valida) : obras
}

/**
 * Filtro do financeiro: a conta é da empresa escolhida? O que não é de obra (despesa administrativa) ainda não tem
 * empresa e aparece em todas.
 */
export function contaDaEmpresa(base: Base, escolha: string): (obraId: string | null | undefined) => boolean {
  const daEscolha = new Set(obrasDaEmpresa(base, base.obras, escolha).map((obra) => obra.id))
  const deOutra = new Set(base.obras.filter((obra) => !daEscolha.has(obra.id)).map((obra) => obra.id))
  return (obraId) => !obraId || !deOutra.has(obraId)
}
