import { describe, expect, it } from 'vitest'

import { criarBaseInicial } from '@/dados/seed'
import { anotarRecebida, juntarRecebidas, semRecebidas } from '@/nuvem/tempoReal'

const mensagem = (id: string, texto: string, apagada?: object) => ({ id, texto, anexos: [], apagada })

describe('mensagens em tempo real', () => {
  it('soma a mensagem que chegou, marca a apagada e não desfaz o apagar', () => {
    const base = criarBaseInicial()
    const recebidas = semRecebidas()
    expect(juntarRecebidas(base, recebidas)).toBe(base)

    anotarRecebida(recebidas, 'mensagens_conversa', mensagem('m1', 'oi'))
    const comUma = juntarRecebidas(base, recebidas)
    expect(comUma.mensagens).toHaveLength(1)
    expect(juntarRecebidas(comUma, recebidas)).toBe(comUma)

    anotarRecebida(recebidas, 'mensagens_conversa', mensagem('m1', '', { em: 'x' }))
    anotarRecebida(recebidas, 'mensagens_apagadas', mensagem('m1', 'oi'))
    anotarRecebida(recebidas, 'mensagens_conversa', mensagem('m1', 'oi'))
    const apagada = juntarRecebidas(comUma, recebidas)
    expect([apagada.mensagens[0]!.texto, apagada.mensagens[0]!.apagada, apagada.mensagensApagadas.length]).toEqual(['', { em: 'x' }, 1])

    // Uma leitura antiga, sem a marca, continua mostrando apagada.
    expect(juntarRecebidas(comUma, recebidas).mensagens[0]!.apagada).toBeTruthy()
  })
})
