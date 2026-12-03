import { describe, expect, it } from 'vitest'
import { interpretarData, mascararData } from '@/domain/datas'

describe('máscara de data', () => {
  it('coloca as barras enquanto digita', () => {
    expect(mascararData('2')).toBe('2')
    expect(mascararData('251')).toBe('25/1')
    expect(mascararData('25122026')).toBe('25/12/2026')
    expect(mascararData('25/12/2026999')).toBe('25/12/2026')
  })
  it('o resultado é aceito pelo interpretador de datas', () => {
    expect(interpretarData(mascararData('25122026'))).toBe('2026-12-25')
    expect(interpretarData(mascararData('31022026'))).toBe('invalida')
  })
})
