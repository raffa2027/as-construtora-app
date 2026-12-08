import { Alert, Platform } from 'react-native'

/** Pergunta sim ou não. Na web usa a caixa do navegador, porque o Alert do React Native não aparece lá. */
export function confirmar(titulo: string, texto: string, rotuloSim = 'Sim', rotuloNao = 'Cancelar'): Promise<boolean> {
  if (Platform.OS === 'web') {
    const caixa = (globalThis as { confirm?: (mensagem: string) => boolean }).confirm
    return Promise.resolve(caixa ? caixa(`${titulo}\n\n${texto}`) : true)
  }
  return new Promise((resolver) => {
    Alert.alert(
      titulo,
      texto,
      [
        { text: rotuloNao, style: 'cancel', onPress: () => resolver(false) },
        { text: rotuloSim, onPress: () => resolver(true) },
      ],
      { cancelable: true, onDismiss: () => resolver(false) },
    )
  })
}
