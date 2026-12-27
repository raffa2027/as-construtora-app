import { describe, expect, it } from 'vitest'

import { criarBaseInicial } from '@/dados/seed'
import { baixarLinhas, enviarPendencias } from '@/nuvem/sincronizacao'
import type { BaseDados } from '@/domain/tipos'

/** Servidor de mentira que anota o que foi pedido. */
function servidor() {
  const pedidos: unknown[][] = []
  const cliente = {
    from: (tabela: string) => ({
      upsert: async (linhas: { id: string }[], opcoes: unknown) => (pedidos.push(['upsert', tabela, linhas.map((l) => l.id), opcoes]), { error: null }),
      update: () => ({
        eq: (_coluna: string, id: string) => ({
          is: async (coluna: string, valor: null) => (pedidos.push(['update', tabela, id, coluna, valor]), { error: null }),
        }),
      }),
    }),
  }
  return { pedidos, cliente: cliente as unknown as Parameters<typeof enviarPendencias>[0] }
}

const mensagem = (id: string, apagada?: object) => ({ id, obraId: 'o1', tipo: 'grupo', participantes: [], remetenteId: 'u', texto: '', anexos: [], em: '2026-12-27T17:00:00.000Z', apagada })

describe('envio da fila', () => {
  it('reenvio de mensagem já recebida pelo servidor não a regrava, e apagar de novo não é recusado', async () => {
    const base = { ...criarBaseInicial(), mensagens: [mensagem('nova'), mensagem('nova-apagada', { em: 'x' }), mensagem('antiga', { em: 'x' })] } as unknown as BaseDados
    const { pedidos, cliente } = servidor()
    const falha = await enviarPendencias(cliente, base, { mensagens_conversa: { novas: ['nova', 'nova-apagada'], alteradas: ['antiga'], apagar: [] } })
    expect(falha).toBeNull()
    expect(pedidos).toEqual([
      ['upsert', 'mensagens_conversa', ['nova', 'nova-apagada'], { onConflict: 'id', ignoreDuplicates: true }],
      ['update', 'mensagens_conversa', 'nova-apagada', 'dados->apagada', null],
      ['update', 'mensagens_conversa', 'antiga', 'dados->apagada', null],
    ])
  })
})

describe('leitura da nuvem', () => {
  it('lê todas as tabelas, poucas de cada vez', async () => {
    let abertas = 0
    let maximo = 0
    const cliente = {
      from: () => ({
        select: () => ({
          range: async () => {
            maximo = Math.max(maximo, ++abertas)
            await new Promise((pronto) => setTimeout(pronto, 1))
            abertas -= 1
            return { data: [], error: null }
          },
        }),
      }),
    } as unknown as Parameters<typeof baixarLinhas>[0]
    const lido = await baixarLinhas(cliente)
    expect('linhas' in lido && Object.keys(lido.linhas).length).toBeGreaterThan(40)
    expect(maximo).toBe(5)
  })
})
