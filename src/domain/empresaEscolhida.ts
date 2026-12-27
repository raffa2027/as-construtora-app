import type { BaseDados, Obra } from '@/domain/tipos'

/**
 * A empresa em que se está trabalhando. A SPE é uma empresa à parte, com CNPJ e contas próprias; a construtora junta as
 * suas obras e as das filiais do RET. É uma organização da visão, não uma trava de acesso.
 */

export const TODAS_AS_EMPRESAS = 'todas'
export const GRUPO_DA_CONSTRUTORA = 'construtora'

/** O grupo da obra: o id da SPE ou a construtora (convencional, filial do RET e obra ainda sem empresa). */
export function grupoDaObra(base: Pick<BaseDados, 'empresas'>, obra: Pick<Obra, 'empresaDeVendasId'>): string {
  const empresa = base.empresas.find((item) => item.id === obra.empresaDeVendasId)
  return empresa?.tipo === 'SPE' ? empresa.id : GRUPO_DA_CONSTRUTORA
}

/** As escolhas do seletor. Vazio enquanto não houver SPE: aí não há o que separar. */
export function opcoesDeEmpresa(base: Pick<BaseDados, 'empresas' | 'obras'>): { valor: string; rotulo: string }[] {
  const spes = base.empresas
    .filter((item) => item.tipo === 'SPE' && (!item.inativa || base.obras.some((obra) => obra.empresaDeVendasId === item.id)))
    .sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR'))
  if (spes.length === 0) return []
  return [
    { valor: TODAS_AS_EMPRESAS, rotulo: 'Todas as empresas' },
    { valor: GRUPO_DA_CONSTRUTORA, rotulo: 'Construtora' },
    ...spes.map((item) => ({ valor: item.id, rotulo: item.razaoSocial })),
  ]
}

/** A escolha que vale: a guardada, se ainda existir; senão todas. */
export const escolhaValida = (base: Pick<BaseDados, 'empresas' | 'obras'>, escolha: string): string =>
  opcoesDeEmpresa(base).some((item) => item.valor === escolha) ? escolha : TODAS_AS_EMPRESAS

export function obrasDaEmpresa(base: Pick<BaseDados, 'empresas' | 'obras'>, obras: Obra[], escolha: string): Obra[] {
  const valida = escolhaValida(base, escolha)
  return valida === TODAS_AS_EMPRESAS ? obras : obras.filter((obra) => grupoDaObra(base, obra) === valida)
}
