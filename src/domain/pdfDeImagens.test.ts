import { describe, expect, it } from 'vitest'
import { cortesDePagina, montarPdf } from '@/domain/pdfDeImagens'

describe('cortes de página do PDF', () => {
  it('um documento curto é uma página só', () => {
    expect(cortesDePagina([100, 200], 300, 1000)).toEqual([[0, 300]])
  })
  it('corta no fim da última linha que cabe, sem deixar pedaço de fora', () => {
    expect(cortesDePagina([400, 900, 950, 1100, 1900], 2100, 1000)).toEqual([[0, 950], [950, 1900], [1900, 2100]])
  })
  it('corta no tamanho da folha quando não há linha que sirva', () => {
    expect(cortesDePagina([100], 2500, 1000)).toEqual([[0, 1000], [1000, 2000], [2000, 2500]])
  })
})

describe('montagem do PDF', () => {
  it('tem uma página por imagem e a tabela aponta para cada objeto', () => {
    const imagem = { jpeg: new Uint8Array([255, 216, 255, 217]), largura: 10, altura: 20 }
    const pdf = String.fromCharCode(...montarPdf([imagem, imagem], 40))
    expect(pdf.startsWith('%PDF-1.4')).toBe(true)
    expect(pdf.endsWith('%%EOF')).toBe(true)
    expect(pdf).toContain('/Count 2')
    const inicio = Number(pdf.match(/startxref\n(\d+)/)![1])
    expect(pdf.slice(inicio, inicio + 4)).toBe('xref')
    const posicoes = [...pdf.slice(inicio).matchAll(/(\d{10}) 00000 n/g)].map((achado) => Number(achado[1]))
    posicoes.forEach((posicao, indice) => expect(pdf.slice(posicao).startsWith(`${indice + 1} 0 obj`)).toBe(true))
  })
})
