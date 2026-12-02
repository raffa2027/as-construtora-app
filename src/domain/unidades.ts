import { formatarDataIso, formatarNumero } from '@/domain/datas'
import type { Unidade, ValorCampo } from '@/domain/tipos'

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

export type MudancaCampo = { campo: string; antes: string; depois: string }

/** Cada campo que mudou vira um registro. Espelhos de bloco e características não entram de novo. */
export function mudancasDoCadastro(
  antes: Pick<Unidade, 'bloco' | 'andar' | 'numero' | 'caracteristicas' | 'area' | 'valorPedido' | 'dataDisponibilidade' | 'valoresCampos'>,
  depois: Pick<Unidade, 'bloco' | 'andar' | 'numero' | 'caracteristicas' | 'area' | 'valorPedido' | 'dataDisponibilidade' | 'valoresCampos'>,
  camposObra: { id: string; nome: string }[],
): MudancaCampo[] {
  const lista: MudancaCampo[] = []
  const comparar = (campo: string, valorAntes: string, valorDepois: string) => {
    if (valorAntes !== valorDepois) lista.push({ campo, antes: valorAntes, depois: valorDepois })
  }
  comparar('Bloco', antes.bloco.trim(), depois.bloco.trim())
  comparar('Andar', antes.andar.trim(), depois.andar.trim())
  comparar('Número do apartamento', antes.numero.trim(), depois.numero.trim())
  comparar('Características', antes.caracteristicas.trim(), depois.caracteristicas.trim())
  comparar('Área (m²)', formatarNumero(antes.area), formatarNumero(depois.area))
  comparar('Valor pedido (R$)', formatarNumero(antes.valorPedido), formatarNumero(depois.valorPedido))
  comparar('Data de disponibilidade', formatarDataIso(antes.dataDisponibilidade), formatarDataIso(depois.dataDisponibilidade))
  const ids = new Set([
    ...camposObra.map((campo) => campo.id),
    ...antes.valoresCampos.map((item) => item.campoId),
    ...depois.valoresCampos.map((item) => item.campoId),
  ])
  for (const id of ids) {
    const nome = camposObra.find((campo) => campo.id === id)?.nome.trim() || 'Campo da obra'
    comparar(nome, antes.valoresCampos.find((item) => item.campoId === id)?.valor.trim() ?? '', depois.valoresCampos.find((item) => item.campoId === id)?.valor.trim() ?? '')
  }
  return lista
}

/** Unidade nunca é removida nem desativada. O cadastro só é corrigido. */
export function decidirRemocao(): { acao: 'bloquear'; motivo: string } {
  return {
    acao: 'bloquear',
    motivo: 'Unidade não pode ser removida nem desativada. Corrija o cadastro se houver erro.',
  }
}
