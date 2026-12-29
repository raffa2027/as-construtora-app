import { semAcento } from '@/domain/estrutura'
import type { BaseDados, ValorCampo } from '@/domain/tipos'

export type LinhaUnidade = {
  chave: string
  id: string | null
  bloco: string
  andar: string
  numero: string
  area: string
  caracteristicas: string
  valoresCampos: ValorCampo[]
}

export function linhaEmBranco(chave: string, campos: { id: string }[]): LinhaUnidade {
  return {
    chave,
    id: null,
    bloco: '',
    andar: '',
    numero: '',
    area: '',
    caracteristicas: '',
    valoresCampos: campos.map((campo) => ({ campoId: campo.id, valor: '' })),
  }
}

/** A quantidade só abre linhas. O número do apartamento não é gerado. */
export function criarLinhasEmBranco(quantidade: number, campos: { id: string }[], inicio = 0): LinhaUnidade[] {
  const total = Math.max(0, Math.floor(quantidade))
  return Array.from({ length: total }, (_, indice) => linhaEmBranco(`nova-${inicio + indice}-${indice}`, campos))
}

export function chaveBlocoNumero(bloco: string, numero: string): string {
  return `${semAcento(bloco)}|${semAcento(numero)}`
}

/** Índices das linhas cujo bloco + número se repetem. Linha sem número não entra. */
export function indicesDuplicados(linhas: Pick<LinhaUnidade, 'bloco' | 'numero'>[]): number[] {
  const vistos = new Map<string, number>()
  const ruins = new Set<number>()
  linhas.forEach((linha, indice) => {
    if (!linha.numero.trim()) return
    const chave = chaveBlocoNumero(linha.bloco, linha.numero)
    const anterior = vistos.get(chave)
    if (anterior === undefined) vistos.set(chave, indice)
    else {
      ruins.add(anterior)
      ruins.add(indice)
    }
  })
  return [...ruins]
}

/**
 * A unidade pode ser excluída enquanto não tiver venda. A venda entra na etapa 5:
 * até lá nenhuma unidade tem venda, então esta função devolve falso. Ao criar o cadastro de vendas, consulte-o aqui.
 */
/** Venda em curso ou desistida: nos dois casos há histórico que ficaria sem o apartamento. */
export function unidadeTemVenda(base: Pick<BaseDados, 'vendasUnidade'>, unidadeId: string): boolean {
  return base.vendasUnidade.some((venda) => venda.unidadeId === unidadeId)
}

export function decidirRemocao(temVenda: boolean): { acao: 'bloquear'; motivo: string } | { acao: 'excluir' } {
  if (temVenda) {
    return { acao: 'bloquear', motivo: 'Unidade com venda não pode ser excluída. Corrija o cadastro se houver erro.' }
  }
  return { acao: 'excluir' }
}

/** Texto curto da unidade para listas e seletores. Ex.: "Apto 101 · Bloco A · 1º andar". */
export function rotuloUnidade(unidade: { numero: string; bloco?: string; andar?: string }): string {
  return [`Apto ${unidade.numero || 'sem número'}`, unidade.bloco ? `Bloco ${unidade.bloco}` : '', unidade.andar ?? ''].filter(Boolean).join(' · ')
}

export type GrupoDeUnidades<T> = { titulo: string; unidades: T[] }

/** Agrupa por bloco e andar, na ordem das listas da obra. A busca olha o número do apartamento. */
export function agruparUnidades<T extends { numero: string; bloco?: string; andar?: string }>(
  unidades: T[],
  blocos: string[],
  andares: string[],
  busca: string,
): GrupoDeUnidades<T>[] {
  const termo = busca.trim().toLocaleLowerCase('pt-BR')
  const posicao = (lista: string[], valor: string) => {
    const indice = lista.indexOf(valor)
    return indice < 0 ? lista.length : indice
  }
  const ordenadas = unidades
    .filter((unidade) => !termo || unidade.numero.toLocaleLowerCase('pt-BR').includes(termo))
    .sort((a, b) =>
      posicao(blocos, a.bloco ?? '') - posicao(blocos, b.bloco ?? '')
      || posicao(andares, a.andar ?? '') - posicao(andares, b.andar ?? '')
      || a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }))
  const grupos: GrupoDeUnidades<T>[] = []
  for (const unidade of ordenadas) {
    const titulo = [unidade.bloco ? `Bloco ${unidade.bloco.replace(/^bloco\s+/i, '')}` : '', unidade.andar ?? ''].filter(Boolean).join(' · ') || 'Sem andar informado'
    const ultimo = grupos.at(-1)
    if (ultimo?.titulo === titulo) ultimo.unidades.push(unidade)
    else grupos.push({ titulo, unidades: [unidade] })
  }
  return grupos
}
