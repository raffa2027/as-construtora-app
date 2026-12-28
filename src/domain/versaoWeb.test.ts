import { describe, expect, it } from 'vitest'
import { temVersaoNova } from '@/domain/versaoWeb'

const pagina = (nome: string) => `<div id="root"></div><script src="/_expo/static/js/web/entry-${nome}.js" defer></script>`

describe('versão nova do site', () => {
  it('não avisa quando a página pede o que já está carregado, mesmo com partes carregadas depois', () => {
    expect(temVersaoNova(pagina('aaa'), ['/_expo/static/js/web/entry-aaa.js', '/_expo/static/js/web/obras-bbb.js'])).toBe(false)
  })
  it('avisa quando o programa publicado é outro', () => {
    expect(temVersaoNova(pagina('ccc'), ['/_expo/static/js/web/entry-aaa.js'])).toBe(true)
  })
  it('não avisa com uma resposta que não é a página do app', () => {
    expect(temVersaoNova('<html>Entre na rede Wi-Fi</html>', [])).toBe(false)
  })
})
