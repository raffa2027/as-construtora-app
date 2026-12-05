import { createElement } from 'react'
import { Image } from 'react-native'

export function Visualizador({ uri, imagem, altura }: { uri: string; imagem: boolean; altura: number }) {
  if (imagem) return <Image source={{ uri }} resizeMode="contain" style={{ width: '100%', height: altura }} />
  return createElement('iframe', { src: uri, title: 'Documento', style: { width: '100%', height: altura, border: 0 } })
}
