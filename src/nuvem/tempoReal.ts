import type { BaseDados, MensagemConversa } from '@/domain/tipos'

/**
 * Conversas em tempo real: o Supabase avisa cada mensagem gravada, sem esperar a próxima leitura de tudo.
 * O que chega fica guardado aqui e é somado a toda base nova, para uma leitura antiga não fazê-lo sumir.
 */

type Apagada = BaseDados['mensagensApagadas'][number]
export type Recebidas = { mensagens: Map<string, MensagemConversa>; apagadas: Map<string, Apagada> }

export const semRecebidas = (): Recebidas => ({ mensagens: new Map(), apagadas: new Map() })

export function anotarRecebida(recebidas: Recebidas, tabela: string, dados: unknown): void {
  const item = dados as { id?: string } | undefined
  if (!item?.id) return
  if (tabela === 'mensagens_conversa') {
    // Os avisos podem chegar fora de ordem: apagada não volta a ser normal.
    if (!recebidas.mensagens.get(item.id)?.apagada) recebidas.mensagens.set(item.id, item as MensagemConversa)
  } else if (tabela === 'mensagens_apagadas') recebidas.apagadas.set(item.id, item as Apagada)
}

/** A base com o que chegou. Só acrescenta mensagem ou a marca como apagada; devolve a mesma base se nada mudou. */
export function juntarRecebidas(base: BaseDados, recebidas: Recebidas): BaseDados {
  const porId = new Map(base.mensagens.map((item) => [item.id, item]))
  const novas = [...recebidas.mensagens.values()].filter((item) => {
    const atual = porId.get(item.id)
    return !atual || Boolean(item.apagada && !atual.apagada)
  })
  const originais = new Set(base.mensagensApagadas.map((item) => item.id))
  const apagadas = [...recebidas.apagadas.values()].filter((item) => !originais.has(item.id))
  if (!novas.length && !apagadas.length) return base
  for (const item of novas) porId.set(item.id, item)
  return { ...base, mensagens: [...porId.values()], mensagensApagadas: [...base.mensagensApagadas, ...apagadas] }
}
