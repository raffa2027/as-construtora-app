import { describe, expect, it } from 'vitest'
import { semGritar } from './nomes'

describe('semGritar', () => {
  it('deixa só as iniciais em maiúscula', () => {
    expect(semGritar('RESIDENCIAL MERLOT')).toBe('Residencial Merlot')
    expect(semGritar('EDIFÍCIO SÃO JOSÉ DO VALE II')).toBe('Edifício São José do Vale II')
  })
  it('não mexe em nome já escrito com minúsculas', () => {
    expect(semGritar('Residencial ABC')).toBe('Residencial ABC')
  })
})
