import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native'
import { versaoDoTema } from '@/ui/tema'

/**
 * Folha de estilos que acompanha o tema escolhido pela empresa: é montada no primeiro uso
 * e refeita só quando o tema muda. Use no lugar de StyleSheet.create.
 */
export function estilosDoTema<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(fabrica: () => T): T {
  let versao = -1
  let feitos: T | null = null
  return new Proxy({} as T, {
    get: (_alvo, chave) => {
      if (feitos === null || versao !== versaoDoTema()) {
        feitos = StyleSheet.create(fabrica()) as T
        versao = versaoDoTema()
      }
      return feitos[chave as keyof T]
    },
  })
}
