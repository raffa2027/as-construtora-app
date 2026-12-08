import { describe, expect, it } from 'vitest'
import { erroAoSairDaData, erroDaDataDigitada, interpretarData, interpretarNumero, lerQuantidade, mascararData, mascararQuantidade, mascararValor, quantidadeParaTexto, sufixoDaQuantidade } from '@/domain/datas'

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

describe('máscara de valor', () => {
  it('os dois últimos dígitos viram centavos e os milhares ganham ponto', () => {
    expect(mascararValor('')).toBe('')
    expect(mascararValor('5')).toBe('0,05')
    expect(mascararValor('0,05')).toBe('0,05')
    expect(mascararValor('12345')).toBe('123,45')
    expect(mascararValor('1.234.567,89')).toBe('1.234.567,89')
    expect(mascararValor('0,00')).toBe('')
  })
  it('o resultado é entendido pelo interpretador de números', () => {
    expect(interpretarNumero(mascararValor('123456789'))).toBe(1234567.89)
  })
})

describe('quantidade', () => {
  it('digita do jeito natural: 3 fica 3 e 3,5 fica 3,5', () => {
    expect(mascararQuantidade('3')).toBe('3')
    expect(mascararQuantidade('35')).toBe('35')
    expect(mascararQuantidade('3,5')).toBe('3,5')
    expect(mascararQuantidade('3.5')).toBe('3,5')
    expect(mascararQuantidade('3,')).toBe('3,')
    expect(mascararQuantidade(',5')).toBe('0,5')
  })

  it('limita a duas casas, tira letras e zeros à esquerda', () => {
    expect(mascararQuantidade('3,456')).toBe('3,45')
    expect(mascararQuantidade('a1b2')).toBe('12')
    expect(mascararQuantidade('007')).toBe('7')
    expect(mascararQuantidade('1,2,3')).toBe('1,23')
  })

  it('lê a quantidade, inclusive incompleta, e completa o formato ao sair', () => {
    expect(lerQuantidade('')).toBe(0)
    expect(lerQuantidade('3,')).toBe(3)
    expect(lerQuantidade('3,5')).toBe(3.5)
    expect(lerQuantidade('12')).toBe(12)
    expect(quantidadeParaTexto(3)).toBe('3,00')
    expect(quantidadeParaTexto(3.5)).toBe('3,50')
    expect(quantidadeParaTexto(0)).toBe('')
  })

  it('mostra o que falta para chegar a 0,00 enquanto digita', () => {
    expect(sufixoDaQuantidade('')).toBe('')
    expect(sufixoDaQuantidade('3')).toBe(',00')
    expect(sufixoDaQuantidade('35')).toBe(',00')
    expect(sufixoDaQuantidade('3,')).toBe('00')
    expect(sufixoDaQuantidade('3,5')).toBe('0')
    expect(sufixoDaQuantidade('3,50')).toBe('')
  })
})
