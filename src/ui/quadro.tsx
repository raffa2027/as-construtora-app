import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** Um quadro por assunto: faixa dourada com o título e, à direita, a situação. */
export function Quadro({ titulo, direita, children }: { titulo: string; direita?: ReactNode; children: ReactNode }) {
  return (
    <View style={estilos.quadro}>
      <View style={estilos.faixa}>
        <Text style={estilos.titulo}>{titulo}</Text>
        {direita ? <View style={estilos.direita}>{direita}</View> : null}
      </View>
      <View style={estilos.corpo}>{children}</View>
    </View>
  )
}

const estilos = StyleSheet.create({
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  faixa: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 7 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, flex: 1 },
  direita: { flexDirection: 'row', gap: 4 },
  corpo: { paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
})
