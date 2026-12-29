import { useEffect } from 'react'
import { nomeDaEmpresa } from '@/domain/aparencia'
import { logoPara } from '@/domain/imagens'
import { useSessao } from '@/estado/sessao'

const NOME_NEUTRO = 'MMV Obras'
const APPLE_NEUTRO = '/icones/apple-touch-icon.png'
const MANIFESTO_NEUTRO = '/manifest.json'

/** Desenha a logomarca num quadrado branco, sem esticar nem cortar, com margem para o celular arredondar os cantos. */
function quadrado(imagem: HTMLImageElement, lado: number): string | null {
  const tela = document.createElement('canvas')
  tela.width = lado
  tela.height = lado
  const desenho = tela.getContext('2d')
  if (!desenho) return null
  desenho.fillStyle = '#FFFFFF'
  desenho.fillRect(0, 0, lado, lado)
  const largura = imagem.naturalWidth || lado
  const altura = imagem.naturalHeight || lado
  const escala = Math.min((lado * 0.72) / largura, (lado * 0.72) / altura)
  desenho.drawImage(imagem, (lado - largura * escala) / 2, (lado - altura * escala) / 2, largura * escala, altura * escala)
  return tela.toDataURL('image/png')
}

function aplicar(nome: string, apple: string, manifesto: string) {
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', nome)
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', apple)
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', manifesto)
}

/**
 * Quem entra e só depois usa "Adicionar à Tela de Início" leva o nome e a logomarca da própria construtora.
 * O celular guarda o ícone na hora de adicionar: se a logomarca mudar, é preciso adicionar de novo.
 */
export function IconeDaConstrutora() {
  const { base, marcaLembrada } = useSessao()
  const origem = base ?? marcaLembrada
  const logo = logoPara('login', origem?.logo)
  const nome = nomeDaEmpresa(origem) || NOME_NEUTRO
  const fonte = logo ? `data:${logo.mime};base64,${logo.base64}` : null

  useEffect(() => {
    aplicar(nome, APPLE_NEUTRO, MANIFESTO_NEUTRO)
    if (!fonte) return
    let vivo = true
    const imagem = new window.Image()
    imagem.onload = () => {
      const [pequeno, medio, grande] = [180, 192, 512].map((lado) => quadrado(imagem, lado))
      if (!vivo || !pequeno || !medio || !grande) return
      const raiz = `${window.location.origin}/`
      const manifesto = {
        id: raiz, name: nome, short_name: nome, lang: 'pt-BR', start_url: raiz, scope: raiz, display: 'standalone', background_color: '#FFFFFF', theme_color: '#1A1A1A',
        icons: [{ src: medio, sizes: '192x192', type: 'image/png' }, { src: grande, sizes: '512x512', type: 'image/png' }],
      }
      aplicar(nome, pequeno, `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifesto))}`)
    }
    imagem.src = fonte
    return () => {
      vivo = false
    }
  }, [fonte, nome])

  return null
}
