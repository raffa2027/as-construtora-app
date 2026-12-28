import { estilosDoTema } from '@/ui/estilosDoTema'
import { useEffect, useSyncExternalStore } from 'react'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tema, tipografia } from '@/ui/tema'

/** Aviso passageiro de que algo foi gravado. Fica fora das telas, então sobrevive a "voltar" depois de salvar. */
let atual: { id: number; texto: string } | null = null
let contador = 0
let temporizador: ReturnType<typeof setTimeout> | null = null
const ouvintes = new Set<() => void>()

function avisarOuvintes() {
  for (const ouvinte of ouvintes) ouvinte()
}

export function confirmarGravacao(texto = 'Salvo com sucesso.') {
  // Texto vazio: grava sem avisar (botões de liga e desliga, que se explicam sozinhos).
  if (!texto) return
  contador += 1
  atual = { id: contador, texto }
  if (temporizador) clearTimeout(temporizador)
  temporizador = setTimeout(() => { atual = null; avisarOuvintes() }, 3500)
  avisarOuvintes()
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => { ouvintes.delete(ouvinte) }
}

export function ConfirmacaoFlutuante() {
  const aviso = useSyncExternalStore(assinar, () => atual, () => null)
  const { bottom } = useSafeAreaInsets()
  useEffect(() => () => { if (temporizador) clearTimeout(temporizador) }, [])
  if (!aviso) return null
  return (
    <View pointerEvents="none" style={[estilos.area, { bottom: bottom + 16 }]}>
      <View style={estilos.caixa} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={estilos.texto}>{`✓ ${aviso.texto}`}</Text>
      </View>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  area: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1000 },
  caixa: { backgroundColor: tema.sucesso, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 520 },
  texto: { ...tipografia.titulo, color: '#FFFFFF', fontSize: 15, textAlign: 'center' },
}))
