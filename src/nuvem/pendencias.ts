import { diferencas, separarEmLinhas } from '@/nuvem/mapeamento'
import type { BaseDados } from '@/domain/tipos'

/** O que ainda não chegou na nuvem, por tabela: linhas novas, linhas alteradas e linhas apagadas (só os ids). */
export type PendenciasTabela = { novas: string[]; alteradas: string[]; apagar: string[] }
export type Pendencias = Record<string, PendenciasTabela>

/** O que mudou entre duas bases, separando linha nova (nunca esteve na nuvem) de linha alterada. */
export function calcularPendencias(antes: BaseDados, depois: BaseDados): Pendencias {
  const anteriores = separarEmLinhas(antes)
  const resultado: Pendencias = {}
  for (const [tabela, { gravar, apagar }] of Object.entries(diferencas(antes, depois))) {
    const existentes = new Set((anteriores[tabela] ?? []).map((linha) => linha.id))
    resultado[tabela] = {
      novas: gravar.filter((linha) => !existentes.has(linha.id)).map((linha) => linha.id),
      alteradas: gravar.filter((linha) => existentes.has(linha.id)).map((linha) => linha.id),
      apagar,
    }
  }
  return resultado
}

/** Soma duas listas de pendências, na ordem em que aconteceram (b veio depois de a). */
export function juntarPendencias(a: Pendencias, b: Pendencias): Pendencias {
  const resultado: Pendencias = {}
  for (const tabela of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const novas = new Set(a[tabela]?.novas ?? [])
    const alteradas = new Set(a[tabela]?.alteradas ?? [])
    const apagar = new Set(a[tabela]?.apagar ?? [])
    for (const id of b[tabela]?.novas ?? []) {
      if (apagar.delete(id)) alteradas.add(id)
      else novas.add(id)
    }
    for (const id of b[tabela]?.alteradas ?? []) {
      apagar.delete(id)
      if (!novas.has(id)) alteradas.add(id)
    }
    for (const id of b[tabela]?.apagar ?? []) {
      // Se a linha nunca chegou na nuvem, não há o que apagar lá.
      if (novas.delete(id)) continue
      alteradas.delete(id)
      apagar.add(id)
    }
    if (novas.size || alteradas.size || apagar.size) resultado[tabela] = { novas: [...novas], alteradas: [...alteradas], apagar: [...apagar] }
  }
  return resultado
}

export function totalPendencias(pendencias: Pendencias): number {
  return Object.values(pendencias).reduce((soma, tabela) => soma + tabela.novas.length + tabela.alteradas.length + tabela.apagar.length, 0)
}

/** Mensagens de erro que indicam falta de conexão, e não recusa do servidor. */
export function falhaDeRede(mensagem: string): boolean {
  return /failed to fetch|network request failed|networkerror|load failed|internet|offline|timeout|timed out|fetch failed/i.test(mensagem)
}
