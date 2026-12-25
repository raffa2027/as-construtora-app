import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { definirAparencia, nomeDaEmpresa, TEMAS } from '@/domain/aparencia'
import { montarBase, separarEmLinhas } from '@/nuvem/mapeamento'
import { aplicarTema, tema, versaoDoTema } from '@/ui/tema'

function contraste(a: string, b: string): number {
  const luz = (cor: string) => {
    const canal = (i: number) => {
      const v = parseInt(cor.slice(i, i + 2), 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
  }
  const [claro, escuro] = [luz(a), luz(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

describe('aparência', () => {
  it('todos os temas se leem: branco sobre a principal e destaque sobre o fundo claro', () => {
    for (const item of TEMAS) {
      expect(contraste('#FFFFFF', item.primaria), item.nome).toBeGreaterThan(4.5)
      expect(contraste(item.douradoTexto, '#FFFFFF'), item.nome).toBeGreaterThan(4.5)
    }
  })

  it('só o administrador ou quem lança configurações salva, e o nome vazio volta ao padrão', () => {
    const base = criarBaseInicial()
    const admin = base.usuarios.find((item) => item.administradorGeral)!
    expect(definirAparencia(base, 'ninguem', { tema: 'vinho', nomeEmpresa: '' }).ok).toBe(false)
    const salvo = definirAparencia(base, admin.id, { tema: 'vinho', nomeEmpresa: '  Obras Boas  ' })
    expect(salvo.ok && salvo.base.aparencia).toEqual({ tema: 'vinho', nomeEmpresa: 'Obras Boas' })
    expect(nomeDaEmpresa(base)).toBe('Andrade Silva Construtora')
  })

  it('vai e volta da nuvem junto com as configurações', () => {
    const base = { ...criarBaseInicial(), aparencia: { tema: 'azul' as const, nomeEmpresa: 'Obras Boas' } }
    expect(montarBase(separarEmLinhas(base), null).aparencia).toEqual(base.aparencia)
  })

  it('aplicar o tema troca as cores uma vez só, sem mexer nas de situação', () => {
    const perigo = tema.perigo
    const antes = versaoDoTema()
    aplicarTema('marinho')
    aplicarTema('marinho')
    expect(tema.primaria).toBe('#14263F')
    expect(versaoDoTema()).toBe(antes + 1)
    expect(tema.perigo).toBe(perigo)
    aplicarTema('preto')
    expect(tema.primaria).toBe('#1A1A1A')
  })
})
