import { describe, expect, it } from 'vitest'
import { gerarSenhaProvisoria } from '@/domain/acesso'
import { problemaDaSenha } from '@/domain/senha'

describe('regra para senhas novas', () => {
  it('pede 10 caracteres com letras e números', () => {
    for (const fraca of ['telha-r47', '4729184756', 'telha-rio-cafe']) expect(problemaDaSenha(fraca)).toMatch(/Pelo menos 10/)
    expect(problemaDaSenha('telha-rio-47')).toBeNull()
  })

  it('recusa o que é fácil de adivinhar', () => {
    for (const obvia of ['Senha2026xy', 'ab12345678', 'Qwerty20268']) expect(problemaDaSenha(obvia)).toMatch(/adivinhar/)
    expect(problemaDaSenha('Mariana20266', 'Mariana Souza', 'm@x.com')).toMatch(/adivinhar/)
    expect(problemaDaSenha('Obracerta99', '', 'obracerta@x.com')).toMatch(/adivinhar/)
    expect(problemaDaSenha('Telha-rio-47', 'Jo', 'a@x.com')).toBeNull()
  })

  it('a senha provisória gerada pelo app sempre atende à regra', () => {
    for (const sorte of [0, 0.5, 0.999]) expect(problemaDaSenha(gerarSenhaProvisoria(() => sorte))).toBeNull()
  })
})
