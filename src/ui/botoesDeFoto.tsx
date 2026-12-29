import { View } from 'react-native'
import type { OrigemDaFoto } from '@/dados/fotosComum'
import { Botao } from '@/ui/componentes'
import { umBotaoDeFoto } from '@/ui/umBotaoDeFoto'

/** Os botões para pôr foto no diário e no pós-obra. */
export function BotoesDeFoto({ incluir, pequeno }: { incluir: (origem: OrigemDaFoto) => void; pequeno?: boolean }) {
  if (umBotaoDeFoto) return <Botao pequeno={pequeno} rotulo="Incluir foto" variante="secundario" testID="incluir-foto" onPress={() => incluir('galeria')} />
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}><Botao pequeno={pequeno} rotulo="Tirar foto" variante="secundario" testID="tirar-foto" onPress={() => incluir('camera')} /></View>
      <View style={{ flex: 1 }}><Botao pequeno={pequeno} rotulo="Galeria" variante="secundario" testID="foto-galeria" onPress={() => incluir('galeria')} /></View>
    </View>
  )
}
