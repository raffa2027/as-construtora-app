import { describe, expect, it } from 'vitest'
import { ritmoDaObra } from '@/domain/andamento'

describe('ritmo da obra', () => {
  it('em dia, um pouco atrás (até 5 pontos), atrasada e concluída', () => {
    expect(ritmoDaObra(52, 52)).toBe('em_dia')
    expect(ritmoDaObra(60, 52)).toBe('em_dia')
    expect(ritmoDaObra(47, 52)).toBe('atencao')
    expect(ritmoDaObra(46.99, 52)).toBe('atrasada')
    expect(ritmoDaObra(100, 100)).toBe('concluida')
  })

  it('sem previsto fica em dia', () => {
    expect(ritmoDaObra(10, null)).toBe('em_dia')
  })
})
