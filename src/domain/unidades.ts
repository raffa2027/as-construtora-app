import type { ValorCampo } from '@/domain/tipos'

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

export type VinculoUnidade = {
  venda: boolean
  proposta: boolean
  lancamento: boolean
}

/** Rafael ainda vai decidir entre excluir e desativar. Só este valor muda a política. */
export const POLITICA_REMOCAO_UNIDADE = 'excluir' as 'excluir' | 'desativar'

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
  return `${bloco.trim().toLocaleLowerCase('pt-BR')}|${numero.trim().toLocaleLowerCase('pt-BR')}`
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

/** Etapa 1 ainda não tem venda, proposta nem lançamento. O ponto de consulta fica aqui. */
export function vinculosDaUnidade(_unidadeId: string): VinculoUnidade {
  return { venda: false, proposta: false, lancamento: false }
}

export function unidadeTemVinculo(vinculo: VinculoUnidade): boolean {
  return vinculo.venda || vinculo.proposta || vinculo.lancamento
}

export function decidirRemocao(unidadeId: string, vinculo: VinculoUnidade = vinculosDaUnidade(unidadeId)):
  | { acao: 'excluir' }
  | { acao: 'desativar' }
  | { acao: 'bloquear'; motivo: string } {
  if (unidadeTemVinculo(vinculo)) {
    return { acao: 'bloquear', motivo: 'Esta unidade tem venda, proposta ou lançamento. A remoção fica bloqueada.' }
  }
  if (POLITICA_REMOCAO_UNIDADE === 'desativar') return { acao: 'desativar' }
  return { acao: 'excluir' }
}
