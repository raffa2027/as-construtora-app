import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { marcaDoPdf } from '@/domain/marcaPdf'
import { documento } from '@/domain/relatorioOrcamento'

describe('marca nos PDFs', () => {
  const vazia = criarBaseInicial()
  const comNome = { ...vazia, aparencia: { tema: 'preto' as const, nomeEmpresa: 'Obras <Boas>' } }

  it('não põe marca de ninguém em quem não enviou a sua', () => {
    expect(marcaDoPdf(vazia, '46px')).toBe('')
    expect(documento(vazia, 't', '<p>x</p>')).not.toMatch(/<img|A&amp;S|Andrade/)
  })

  it('usa o nome em texto e, havendo logomarca, a imagem enviada', () => {
    expect(marcaDoPdf(comNome, '46px')).toContain('Obras &lt;Boas&gt;')
    const horizontal = { nomeArquivo: 'a.png', mime: 'image/png', base64: 'QUJD' } as NonNullable<typeof vazia.logo.horizontal>
    expect(documento({ ...comNome, logo: { ...vazia.logo, horizontal } }, 't', '')).toContain('src="data:image/png;base64,QUJD"')
    const quadrada = { ...horizontal, base64: 'UVVB' }
    expect(marcaDoPdf({ ...comNome, logo: { ...vazia.logo, horizontal, quadrada } }, '46px')).toContain('base64,UVVB')
  })
})
