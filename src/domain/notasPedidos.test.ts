import { describe, expect, it } from 'vitest'

import { normalizarBase } from '@/dados/normalizar'
import { criarBaseInicial } from '@/dados/seed'
import { acoesDoModulo, permissoesPadrao } from '@/domain/permissoes'
import type { BaseDados } from '@/domain/tipos'

/** A base como veio de antes da chave existir: os perfis não têm 'notas_pedidos'. */
function baseAntiga(): BaseDados {
  const base = criarBaseInicial()
  return {
    ...base,
    perfis: base.perfis.map((perfil) => {
      const permissoes = { ...perfil.permissoes } as Record<string, unknown>
      delete permissoes.notas_pedidos
      return { ...perfil, permissoes: permissoes as typeof perfil.permissoes }
    }),
  }
}

const verNotas = (base: BaseDados, codigo: string) => base.perfis.find((perfil) => perfil.codigo === codigo)!.permissoes.notas_pedidos.ver

describe('permissão de Notas e pedidos recebidos', () => {
  it('perfil novo: engenheiro vê, encarregado não', () => {
    expect(permissoesPadrao('engenheiro').notas_pedidos.ver).toBe(true)
    expect(permissoesPadrao('encarregado').notas_pedidos.ver).toBe(false)
  })

  it('perfil gravado antes continua vendo quem já via', () => {
    const base = normalizarBase(baseAntiga())
    expect(verNotas(base, 'engenheiro')).toBe(true)
    expect(verNotas(base, 'encarregado')).toBe(true)
  })

  it('desmarcado, continua desmarcado', () => {
    const base = normalizarBase(baseAntiga())
    const desligada = { ...base, perfis: base.perfis.map((perfil) => (perfil.codigo === 'encarregado' ? { ...perfil, permissoes: { ...perfil.permissoes, notas_pedidos: { ...perfil.permissoes.notas_pedidos, ver: false } } } : perfil)) }
    expect(verNotas(normalizarBase(desligada), 'encarregado')).toBe(false)
  })

  it('só tem a ação Ver', () => {
    expect(acoesDoModulo('notas_pedidos')).toEqual(['ver'])
  })
})
