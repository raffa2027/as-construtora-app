import { Image, View } from 'react-native'
import { WebView } from 'react-native-webview'

/** Mostra o arquivo dentro do app. */
export function Visualizador({ uri, imagem, altura }: { uri: string; imagem: boolean; altura: number }) {
  if (imagem) return <Image source={{ uri }} resizeMode="contain" style={{ width: '100%', height: altura }} />
  return (
    <View style={{ height: altura }}>
      <WebView source={{ uri }} originWhitelist={['file://*']} allowFileAccess allowingReadAccessToURL={uri} style={{ flex: 1 }} />
    </View>
  )
}
