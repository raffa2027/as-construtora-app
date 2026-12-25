import { estilosDoTema } from '@/ui/estilosDoTema'
import { useSyncExternalStore } from 'react'
import { Alert, Modal, Platform, View } from 'react-native'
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
let visivel = false
let pendente: Previa | null = null
const ouvintes = new Set<() => void>()
const avisar = () => { for (const ouvinte of ouvintes) ouvinte() }
const assinar = (ouvinte: () => void) => { ouvintes.add(ouvinte); return () => { ouvintes.delete(ouvinte) } }

export function abrirPrevia(previa: Previa) {
  atual = previa
  visivel = true
  pendente = null
  avisar()
}

function fechar() {
  atual = null
  visivel = false
  pendente = null
  avisar()
}

async function enviar(previa: Previa) {
  try {
    await previa.aoEnviar()
  } catch (erro) {
    Alert.alert('Não foi possível enviar', erro instanceof Error ? erro.message : 'Tente de novo.')
  }
}

/** Esconde a prévia e só abre a folha de compartilhar depois que a janela terminou de fechar: no iPhone ela não abre por cima da prévia nem durante o fechamento. */
function enviarDaPrevia(previa: Previa) {
  pendente = previa
  visivel = false
  avisar()
  // O Android não avisa quando a janela fecha, então espera um instante.
  if (Platform.OS !== 'ios') setTimeout(concluirEnvio, 400)
}

function concluirEnvio() {
  const previa = pendente
  if (!previa) return
  pendente = null
  atual = null
  avisar()
  void enviar(previa)
}

export function PreviaDePdf() {
  const previa = useSyncExternalStore(assinar, () => atual, () => null)
  const aberta = useSyncExternalStore(assinar, () => visivel, () => false)
  const margens = useSafeAreaInsets()
  if (!previa) return null
  const fonte = Platform.OS === 'ios' ? { uri: previa.uri } : { html: previa.html }
  return (
    <Modal visible={aberta} animationType="slide" onRequestClose={fechar} onDismiss={concluirEnvio}>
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
          <View style={{ flex: 1 }}><Botao rotulo="Enviar" testID="enviar-pdf" onPress={() => enviarDaPrevia(previa)} /></View>
        </View>
      </View>
    </Modal>
  )
}

const estilos = estilosDoTema(() => ({
  tela: { flex: 1, backgroundColor: tema.fundo },
  topo: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tema.borda, backgroundColor: tema.branco },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  visor: { flex: 1, backgroundColor: tema.branco },
  rodape: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: tema.borda, backgroundColor: tema.branco },
}))
