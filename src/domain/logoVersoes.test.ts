import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { semAsTrocadas } from '@/domain/logoVersoes'
import { definirLogo, relogioReal } from '@/domain/operacoes'
import type { ImagemGuardada } from '@/domain/tipos'
import { montarBase, separarEmLinhas } from '@/nuvem/mapeamento'

const imagem = (base64: string, sincronizadaEm: string | null = 'x') => ({ nomeArquivo: 'a.png', mime: 'image/png', base64, largura: 1, altura: 1, atualizadaEm: 'x', sincronizadaEm }) as ImagemGuardada

describe('troca de logomarca em outros aparelhos', () => {
  const vazia = criarBaseInicial()
  const admin = vazia.usuarios.find((item) => item.administradorGeral)!
  const enviar = (base: typeof vazia, base64: string) => {
    const resultado = definirLogo(base, admin.id, { horizontal: imagem(base64), quadrada: null, horizontalEscura: null, quadradaEscura: null }, relogioReal())
    if (!resultado.ok) throw new Error(resultado.erro)
    return resultado.base
  }

  it('só marca a posição que mudou', () => {
    const enviada = enviar(vazia, 'QUJD')
    expect(Object.keys(enviada.logoVersoes ?? {})).toEqual(['horizontal'])
    expect(enviar(enviada, 'QUJD').logoVersoes).toEqual(enviada.logoVersoes)
  })

  it('o outro aparelho descarta a imagem antiga para buscar a nova', () => {
    const velho = { ...vazia, logo: { ...vazia.logo, horizontal: imagem('VkVMSE8=') }, logoVersoes: { horizontal: '1' } }
    const nuvem = separarEmLinhas({ ...vazia, logoVersoes: { horizontal: '2' } })
    const lida = montarBase(nuvem, velho)
    expect(lida.logo.horizontal).toBeNull()
    expect(lida.logoVersoes).toEqual({ horizontal: '2' })
    expect(montarBase(separarEmLinhas(velho), velho).logo.horizontal).toEqual(velho.logo.horizontal)
  })

  it('não descarta a que foi escolhida aqui e ainda não subiu', () => {
    const logo = { ...vazia.logo, horizontal: imagem('TlZB', null) }
    expect(semAsTrocadas(logo, { horizontal: '1' }, { horizontal: '2' }).horizontal).toEqual(logo.horizontal)
  })
})
