import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario, diaDoAlerta } from '@/domain/alertas'
import type { BaseDados, EntradaDeEstoque } from '@/domain/tipos'

const entrada = (id: string, criadoEm: string): EntradaDeEstoque => ({
  id, obraId: 'o1', materialId: 'm', nome: id, unidade: 'SC', quantidade: 1, valorUnitario: 1, data: '2026-12-01', origem: '',
  situacao: 'pendente', pedidoPorId: 'x', pedidoPorNome: 'Eng', criadoEm,
})

describe('ordem dos alertas', () => {
  it('vai do mais novo para o mais antigo, sem importar a gravidade', () => {
    const inicial = criarBaseInicial()
    const usuario = inicial.usuarios.find((item) => item.administradorGeral)!
    const perfil = inicial.perfis.find((item) => item.id === usuario.perfilId)!
    const obra = { id: 'o1', nome: 'Obra', status: 'EM EXECUÇÃO' } as BaseDados['obras'][number]
    const base: BaseDados = { ...inicial, obras: [obra], entradasEstoque: [entrada('antigo', '2026-12-10T09:00:00Z'), entrada('novo', '2026-12-22T15:00:00Z'), entrada('meio', '2026-12-15T09:00:00Z')] }
    const titulos = alertasDoUsuario(base, usuario, perfil, '2026-12-23').filter((item) => item.id.startsWith('estoque-inicial-')).map((item) => item.titulo.split(': ')[1])
    expect(titulos).toEqual(['novo', 'meio', 'antigo'])
    const datas = alertasDoUsuario(base, usuario, perfil, '2026-12-23').map((item) => item.quando)
    expect(datas).toEqual([...datas].sort().reverse())
  })

  it('mostra o dia de uma data simples ou com hora', () => {
    expect(diaDoAlerta('2026-12-23')).toBe('2026-12-23')
    expect(diaDoAlerta('2026-12-23T15:00:00Z')).toBe('2026-12-23')
  })
})
