import { StyleSheet, View } from 'react-native'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Título de uma parte da ficha, com o traço embaixo. `direita` nomeia a coluna dos valores. */
export function SecaoDaFicha({ titulo, direita }: { titulo: string; direita?: string }) {
  return (
    <View style={ficha.secao}>
      <Text style={[ficha.coluna, { flex: 1 }]}>{titulo}</Text>
      {direita ? <Text style={ficha.coluna}>{direita}</Text> : null}
    </View>
  )
}

export const ficha = StyleSheet.create({
  // Vai de ponta a ponta, por cima da margem do conteúdo da tela.
  folha: { marginHorizontal: -16, marginTop: -16, backgroundColor: tema.papel },
  secao: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 18, paddingBottom: 6, borderBottomWidth: 1.5, borderBottomColor: tema.tinta },
  coluna: { ...tipografia.texto, color: tema.apagado, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase' },
  bloco: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: tema.fio },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aviso: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: tema.douradoFundo, borderBottomWidth: 1, borderBottomColor: tema.fio },
  texto: { ...tipografia.texto, color: tema.tinta, fontSize: 14, lineHeight: 19 },
  forte: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12, lineHeight: 17 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 16, fontVariant: ['tabular-nums'] },
})
