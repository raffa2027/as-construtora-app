import { useSyncExternalStore } from 'react'
import { Modal, Platform, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { Botao } from '@/ui/componentes'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/**
 * Tela de prévia do PDF, para a pessoa ver o documento antes de enviar. Fica fora das telas, montada uma vez na raiz do app.
 * No iPhone mostra o próprio PDF. No Android o WebView não abre PDF, então mostra o documento em HTML.
 */
export type Previa = { uri: string; html: string; titulo: string; aoEnviar: () => Promise<void> }

let atual: Previa | null = null
const ouvintes = new Set<() => void>()
const avisar = () => { for (const ouvinte of ouvintes) ouvinte() }
const assinar = (ouvinte: () => void) => { ouvintes.add(ouvinte); return () => { ouvintes.delete(ouvinte) } }

export function abrirPrevia(previa: Previa) {
  atual = previa
  avisar()
}

function fechar() {
  atual = null
  avisar()
}

/** Fecha a prévia antes de abrir a folha de compartilhar: no iPhone ela não abre por cima de uma janela modal. */
async function enviarDaPrevia(previa: Previa) {
  fechar()
  await new Promise((resolver) => setTimeout(resolver, 400))
  try { await previa.aoEnviar() } catch { /* a pessoa cancelou o envio */ }
}

export function PreviaDePdf() {
  const previa = useSyncExternalStore(assinar, () => atual, () => null)
  const margens = useSafeAreaInsets()
  if (!previa) return null
  const fonte = Platform.OS === 'ios' ? { uri: previa.uri } : { html: previa.html }
  return (
    <Modal visible animationType="slide" onRequestClose={fechar}>
      <View style={[estilos.tela, { paddingTop: margens.top }]}>
        <View style={estilos.topo}>
          <Text style={estilos.titulo} numberOfLines={1}>{previa.titulo}</Text>
        </View>
        <WebView
          source={fonte}
          originWhitelist={['*']}
          allowFileAccess
          allowingReadAccessToURL={previa.uri}
          scalesPageToFit
          style={estilos.visor}
        />
        <View style={[estilos.rodape, { paddingBottom: Math.max(margens.bottom, 12) }]}>
          <View style={{ flex: 1 }}><Botao rotulo="Fechar" variante="secundario" testID="fechar-previa-pdf" onPress={fechar} /></View>
          <View style={{ flex: 1 }}><Botao rotulo="Enviar" testID="enviar-pdf" onPress={() => { void enviarDaPrevia(previa) }} /></View>
        </View>
      </View>
    </Modal>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: tema.fundo },
  topo: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tema.borda, backgroundColor: tema.branco },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  visor: { flex: 1, backgroundColor: tema.branco },
  rodape: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: tema.borda, backgroundColor: tema.branco },
})
