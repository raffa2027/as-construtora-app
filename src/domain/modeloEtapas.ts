import { interpretarNumero } from '@/domain/datas'
import { erroDeExcessoDePesos, ETAPAS_MODELO, somaDosPesos } from '@/domain/etapas'
import { limparNome, semAcento } from '@/domain/estrutura'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, ModeloEtapa, Relogio } from '@/domain/tipos'

const SO_ADMINISTRADOR = 'Só o administrador geral altera o modelo de etapas.'

function idDoModelo(nome: string): string {
  return `modelo-${semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`
}

/** Modelo que já vem cadastrado: as 10 etapas de sempre, sem peso (a pessoa define). Os ids são fixos para não duplicar. */
export function modeloPadrao(): ModeloEtapa[] {
  return ETAPAS_MODELO.map((nome, indice) => ({
    id: idDoModelo(nome),
    nome,
    ordem: indice + 1,
    peso: null,
    subetapas: [],
  }))
}

export function modeloOrdenado(base: Pick<BaseDados, 'modeloEtapas'>): ModeloEtapa[] {
  return [...base.modeloEtapas].sort((a, b) => a.ordem - b.ordem)
}

export type EntradaModeloEtapa = { nome: string; peso: string; subetapas: string[] }

function administrador(base: BaseDados, autorId: string): boolean {
  return Boolean(base.usuarios.find((item) => item.id === autorId)?.administradorGeral)
}

function renumerar(lista: ModeloEtapa[]): ModeloEtapa[] {
  return lista.map((item, indice) => ({ ...item, ordem: indice + 1 }))
}

export function salvarEtapaDoModelo(base: BaseDados, autorId: string, id: string | null, entrada: EntradaModeloEtapa, relogio: Relogio): Resultado {
  if (!administrador(base, autorId)) return { ok: false, erro: SO_ADMINISTRADOR }
  const lista = modeloOrdenado(base)
  const existente = id ? lista.find((item) => item.id === id) : undefined
  if (id && !existente) return { ok: false, erro: 'Etapa do modelo não encontrada.' }
  const erros: Record<string, string> = {}
  const nome = limparNome(entrada.nome)
  if (!nome) erros.nome = 'Informe o nome da etapa.'
  else if (lista.some((item) => item.id !== id && semAcento(item.nome) === semAcento(nome))) erros.nome = 'O modelo já tem uma etapa com este nome.'
  const pesoLido = interpretarNumero(entrada.peso)
  if (pesoLido === 'invalido' || (pesoLido !== null && (pesoLido < 0 || pesoLido > 100))) erros.peso = 'O peso vai de 0,00 a 100,00.'
  const subetapas: string[] = []
  for (const bruto of entrada.subetapas) {
    const limpo = limparNome(bruto)
    if (!limpo) continue
    if (subetapas.some((outra) => semAcento(outra) === semAcento(limpo))) erros.subetapas = 'Há duas sub-etapas com o mesmo nome.'
    subetapas.push(limpo)
  }
  if (Object.keys(erros).length || pesoLido === 'invalido') return { ok: false, erro: 'Revise a etapa.', erros }
  const peso = pesoLido === null ? null : Math.round(pesoLido * 100) / 100
  const excesso = erroDeExcessoDePesos(somaDosPesos([...lista.filter((item) => item.id !== id).map((item) => item.peso), peso]))
  if (excesso) return { ok: false, erro: excesso, erros: { peso: excesso } }
  const novoId = existente?.id ?? relogio.novoId()
  const item: ModeloEtapa = { id: novoId, nome, ordem: existente?.ordem ?? lista.length + 1, peso, subetapas }
  const nova = existente ? lista.map((atual) => (atual.id === novoId ? item : atual)) : [...lista, item]
  return { ok: true, id: novoId, base: { ...base, modeloEtapas: renumerar(nova) } }
}

export function removerEtapaDoModelo(base: BaseDados, autorId: string, id: string): Resultado {
  if (!administrador(base, autorId)) return { ok: false, erro: SO_ADMINISTRADOR }
  if (!base.modeloEtapas.some((item) => item.id === id)) return { ok: false, erro: 'Etapa do modelo não encontrada.' }
  return { ok: true, base: { ...base, modeloEtapas: renumerar(modeloOrdenado(base).filter((item) => item.id !== id)) } }
}

export function moverEtapaDoModelo(base: BaseDados, autorId: string, id: string, direcao: -1 | 1): Resultado {
  if (!administrador(base, autorId)) return { ok: false, erro: SO_ADMINISTRADOR }
  const lista = modeloOrdenado(base)
  const origem = lista.findIndex((item) => item.id === id)
  if (origem < 0) return { ok: false, erro: 'Etapa do modelo não encontrada.' }
  const destino = origem + direcao
  if (destino < 0 || destino >= lista.length) return { ok: true, base }
  const nova = [...lista]
  nova[origem] = lista[destino]!
  nova[destino] = lista[origem]!
  return { ok: true, base: { ...base, modeloEtapas: renumerar(nova) } }
}

/** Recoloca as etapas padrão que faltarem (não mexe nas que já estão no modelo). */
export function restaurarModeloPadrao(base: BaseDados, autorId: string): Resultado {
  if (!administrador(base, autorId)) return { ok: false, erro: SO_ADMINISTRADOR }
  const nomes = new Set(base.modeloEtapas.map((item) => semAcento(item.nome)))
  const faltam = modeloPadrao().filter((item) => !nomes.has(semAcento(item.nome)))
  return { ok: true, base: { ...base, modeloEtapas: renumerar([...modeloOrdenado(base), ...faltam]) } }
}
