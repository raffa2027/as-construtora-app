import { describe, expect, it } from 'vitest'
import { nomeLocalRemoto, nomeNoStorage } from '@/dados/arquivosComum'

describe('nomes de arquivo na nuvem', () => {
  it('tira acento, espaço e símbolo', () => {
    expect(nomeNoStorage('Licença de Obra (final).pdf')).toBe('Licenca-de-Obra-final-.pdf')
    expect(nomeNoStorage('???')).toBe('arquivo')
  })
  it('gera um nome local único por caminho', () => {
    expect(nomeLocalRemoto('obras/a/diario/d/f1-foto.jpg')).toBe('obras__a__diario__d__f1-foto.jpg')
  })
})
