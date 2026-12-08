import { describe, expect, it } from 'vitest'
import { conferirReferencia, type ItemAnterior } from '@/domain/sinapi/conferencia'
import type { ItemSinapi, Referencia } from '@/domain/sinapi/importacao'

function item(tipo: 'insumo' | 'composicao', codigo: string, preco: number | null, extra: Partial<ItemSinapi> = {}): ItemSinapi {
  return { tipo, codigo, descricao: `ITEM ${codigo}`, unidade: 'UN', classe: 'MATERIAL', preco, material: preco ?? 0, maoDeObra: 0, equipamento: 0, outros: 0, itensSemPreco: 0, ...extra }
}

const base = (itens: ItemSinapi[], mes = '2026-11'): Referencia => ({ mes, uf: 'GO', itens })
const antes = (itens: ItemAnterior[], mes = '2026-10') => ({ mes, itens })

describe('conferência da importação', () => {
  it('conta itens com e sem preço', () => {
    const c = conferirReferencia(base([item('insumo', '1', 10), item('insumo', '2', null), item('composicao', '9', 50)]), null)
    expect(c.insumos).toEqual({ total: 2, comPreco: 1, semPreco: 1 })
    expect(c.composicoes).toEqual({ total: 1, comPreco: 1, semPreco: 0 })
    expect(c.insumosAntes).toBeNull()
    expect(c.avisos).toEqual([])
  })

  it('lista os itens que sumiram e conta os novos', () => {
    const c = conferirReferencia(base([item('insumo', '1', 10), item('insumo', '3', 5)]), antes([item('insumo', '1', 10), item('insumo', '2', 7)]))
    expect(c.sumiram).toBe(1)
    expect(c.sumiramAmostra[0].codigo).toBe('2')
    expect(c.novos).toBe(1)
  })

  it('ordena as maiores variações e conta as que passam do limite', () => {
    const itens = [item('insumo', '1', 12), item('insumo', '2', 20), item('insumo', '3', 10)]
    const velhos = [item('insumo', '1', 10), item('insumo', '2', 10), item('insumo', '3', 10)]
    const c = conferirReferencia(base(itens), antes(velhos))
    expect(c.maioresVariacoes[0]).toMatchObject({ codigo: '2', percentual: 100 })
    expect(c.maioresVariacoes[1]).toMatchObject({ codigo: '1', percentual: 20 })
    expect(c.precosQueMudaramMuito).toBe(1)
  })

  it('avisa quando muitos itens com preço desaparecem', () => {
    const velhos = Array.from({ length: 10 }, (_, i) => item('insumo', String(i), 10))
    const novos = velhos.slice(0, 5)
    const c = conferirReferencia(base(novos), antes(velhos))
    expect(c.avisos.some((a) => a.texto.includes('caíram de 10 para 5'))).toBe(true)
  })

  it('avisa sobre mês repetido e mês mais antigo', () => {
    const velhos = [item('insumo', '1', 10)]
    expect(conferirReferencia(base(velhos, '2026-10'), antes(velhos)).avisos[0].gravidade).toBe('informacao')
    expect(conferirReferencia(base(velhos, '2026-09'), antes(velhos)).avisos[0].texto).toContain('mais antigo')
  })

  it('aponta composição cuja soma das partes difere do custo oficial', () => {
    const boa = item('composicao', '1', 100, { material: 60, maoDeObra: 40 })
    const ruim = item('composicao', '2', 100, { material: 50, maoDeObra: 20 })
    const c = conferirReferencia(base([boa, ruim]), null)
    expect(c.divergentes).toBe(1)
    expect(c.divergentesAmostra[0]).toMatchObject({ codigo: '2', percentual: 30 })
    expect(c.avisos.some((a) => a.texto.includes('divisão entre material e mão de obra'))).toBe(true)
  })

  it('ignora diferença de centavos, que é só arredondamento da tabela', () => {
    const c = conferirReferencia(base([item('composicao', '1', 0.01, { material: 0.018 })]), null)
    expect(c.divergentes).toBe(0)
  })

  it('não cobra divergência de composição com item sem preço', () => {
    const c = conferirReferencia(base([item('composicao', '1', 100, { material: 10, itensSemPreco: 2 })]), null)
    expect(c.divergentes).toBe(0)
  })
})
