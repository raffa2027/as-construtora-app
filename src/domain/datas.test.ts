import { describe, expect, it } from 'vitest'
import { erroAoSairDaData, erroDaDataDigitada, interpretarData, mascararData } from '@/domain/datas'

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

describe('aviso imediato de data', () => {
  it('avisa dia, mês e data inexistente', () => {
    expect(erroDaDataDigitada('15/00/2023')).toBe('Mês inválido.')
    expect(erroDaDataDigitada('00/05/2023')).toBe('Dia inválido.')
    expect(erroDaDataDigitada('32/')).toBe('Dia inválido.')
    expect(erroDaDataDigitada('31/02/2026')).toBe('Essa data não existe.')
    expect(erroDaDataDigitada('25/12/2026')).toBeUndefined()
    expect(erroDaDataDigitada('2')).toBeUndefined()
    expect(erroDaDataDigitada('')).toBeUndefined()
  })
})

describe('saída do campo de data', () => {
  it('só deixa sair com a data vazia ou completa e válida', () => {
    expect(erroAoSairDaData('')).toBeUndefined()
    expect(erroAoSairDaData('25/12/2026')).toBeUndefined()
    expect(erroAoSairDaData('25/1')).toBe('Complete a data: dia/mês/ano.')
    expect(erroAoSairDaData('15/00/2023')).toBe('Mês inválido.')
  })
})
