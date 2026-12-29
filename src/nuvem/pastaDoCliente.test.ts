import { describe, expect, it, vi } from 'vitest'
import { prefixoDoCliente } from '@/nuvem/pastaDoCliente'

const nuvem = { usuario: 'a', cliente: 'cliente-1' as string | null, consultas: 0 }

vi.mock('@/nuvem/cliente', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: nuvem.usuario } } } }) },
    rpc: async () => { nuvem.consultas++; return nuvem.cliente ? { data: nuvem.cliente, error: null } : { data: null, error: { message: 'sem resposta' } } },
  },
}))

describe('pasta de arquivos do cliente', () => {
  it('o primeiro cliente continua na raiz, os outros têm pasta própria, e a resposta vale por usuário', async () => {
    expect(await prefixoDoCliente()).toBe('')
    expect(await prefixoDoCliente()).toBe('')
    expect(nuvem.consultas).toBe(1)
    Object.assign(nuvem, { usuario: 'b', cliente: 'cliente-2' })
    expect(await prefixoDoCliente()).toBe('c/cliente-2/')
  })
  it('sem resposta do servidor não arrisca um caminho', async () => {
    Object.assign(nuvem, { usuario: 'c', cliente: null })
    expect(await prefixoDoCliente()).toBeNull()
  })
})
