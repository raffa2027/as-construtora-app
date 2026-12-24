import { useSyncExternalStore } from 'react'
import { incluirMensagem } from '@/domain/conversas'
import type { BaseDados, MensagemConversa } from '@/domain/tipos'

/** Mensagem que já está na tela mas ainda não terminou de ser gravada. `falha` é o motivo, quando não deu. */
export type MensagemNaFila = { mensagem: MensagemConversa; falha: string | null }
type Gravacao = { lerBase: () => BaseDados | null; persistir: (base: BaseDados) => Promise<void> }

// Fica fora da tela: sair da conversa não perde o que está sendo enviado nem o que falhou.
let itens: MensagemNaFila[] = []
let fila: Promise<void> = Promise.resolve()
const ouvintes = new Set<() => void>()

function trocar(novos: MensagemNaFila[]) {
  itens = novos
  for (const ouvinte of ouvintes) ouvinte()
}

const assinar = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  return () => { ouvintes.delete(ouvinte) }
}

export const useFilaDeMensagens = () => useSyncExternalStore(assinar, () => itens, () => itens)

/** Grava uma mensagem de cada vez, sempre sobre a base mais nova, para uma não apagar a outra. */
export function enviarPelaFila(mensagem: MensagemConversa, gravacao: Gravacao): void {
  trocar([...itens.filter((item) => item.mensagem.id !== mensagem.id), { mensagem, falha: null }])
  fila = fila.then(async () => {
    const base = gravacao.lerBase()
    if (!base) return
    try {
      await gravacao.persistir(incluirMensagem(base, mensagem))
      descartarDaFila(mensagem.id)
    } catch (erro) {
      const falha = erro instanceof Error && erro.message ? erro.message : 'Não foi possível enviar.'
      trocar(itens.map((item) => (item.mensagem.id === mensagem.id ? { mensagem, falha } : item)))
    }
  })
}

export function descartarDaFila(id: string): void {
  trocar(itens.filter((item) => item.mensagem.id !== id))
}
