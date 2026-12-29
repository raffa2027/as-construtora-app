import { describe, expect, it } from 'vitest'
import { ajustarRecorte, arrastarRecorte, ladoDoRecorte, ZOOM_MAXIMO } from '@/domain/recorte'

describe('recorte da foto de perfil', () => {
  it('sem ampliar, pega o menor lado', () => {
    expect(ladoDoRecorte(800, 600, 1)).toBe(600)
    expect(ladoDoRecorte(800, 600, 2)).toBe(300)
  })

  it('não sai da imagem nem passa dos limites de ampliação', () => {
    expect(ajustarRecorte({ x: -50, y: 9999, zoom: 1 }, 800, 600)).toEqual({ x: 300, y: 300, zoom: 1 })
    expect(ajustarRecorte({ x: 400, y: 300, zoom: 99 }, 800, 600).zoom).toBe(ZOOM_MAXIMO)
    expect(ajustarRecorte({ x: 400, y: 300, zoom: 0.2 }, 800, 600).zoom).toBe(1)
  })

  it('arrastar a foto para a direita mostra o que está à esquerda', () => {
    expect(arrastarRecorte({ x: 400, y: 300, zoom: 1 }, 30, 0, 300, 800, 600)).toEqual({ x: 340, y: 300, zoom: 1 })
  })
})
