import { describe, expect, it } from 'vitest'
import { faceJost, fontes, tema, tipografia, varianteDoFundo } from '@/ui/tema'

describe('tipografia Jost', () => {
  it('título usa a Bold e o texto usa a Regular, sem peso sintético', () => {
    expect(tipografia.titulo).toEqual({ fontFamily: fontes.negrito, fontWeight: 'normal', fontStyle: 'normal' })
    expect(tipografia.texto).toEqual({ fontFamily: fontes.regular, fontWeight: 'normal', fontStyle: 'normal' })
  })

  it('escolhe a família pelo peso e pelo itálico e zera o negrito do sistema', () => {
    expect(faceJost('700').fontFamily).toBe(fontes.negrito)
    expect(faceJost('800').fontWeight).toBe('normal')
    expect(faceJost(undefined, 'italic').fontFamily).toBe(fontes.italico)
    expect(faceJost('700', 'italic')).toEqual({
      fontFamily: fontes.negritoItalico,
      fontWeight: 'normal',
      fontStyle: 'normal',
    })
    expect(faceJost('400').fontFamily).toBe(fontes.regular)
  })

  it('escolhe a logo branca no fundo escuro e a cinza no fundo claro', () => {
    expect(varianteDoFundo(tema.primaria)).toBe('escura')
    expect(varianteDoFundo(tema.fundo)).toBe('clara')
    expect(varianteDoFundo(tema.branco)).toBe('clara')
  })
})