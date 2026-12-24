import { describe, expect, it } from 'vitest'
import { semanasDoMes, somarMeses, textoDaData } from '@/domain/calendario'

describe('calendário', () => {
  it('começa dezembro de 2026 na terça e vai até o dia 31', () => {
    const semanas = semanasDoMes({ ano: 2026, mes: 12 })
    expect(semanas[0]).toEqual([null, null, 1, 2, 3, 4, 5])
    expect(semanas.at(-1)).toEqual([27, 28, 29, 30, 31, null, null])
    expect(semanas.every((semana) => semana.length === 7)).toBe(true)
  })

  it('conta o dia 29 de fevereiro só em ano bissexto', () => {
    expect(semanasDoMes({ ano: 2028, mes: 2 }).flat()).toContain(29)
    expect(semanasDoMes({ ano: 2027, mes: 2 }).flat()).not.toContain(29)
  })

  it('vira o ano ao andar pelos meses', () => {
    expect(somarMeses({ ano: 2026, mes: 12 }, 1)).toEqual({ ano: 2027, mes: 1 })
    expect(somarMeses({ ano: 2027, mes: 1 }, -1)).toEqual({ ano: 2026, mes: 12 })
    expect(somarMeses({ ano: 2026, mes: 3 }, 12)).toEqual({ ano: 2027, mes: 3 })
  })

  it('escreve a data no formato do campo', () => {
    expect(textoDaData(2027, 3, 5)).toBe('05/03/2027')
  })
})
