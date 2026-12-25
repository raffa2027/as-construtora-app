import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { tema } from '@/ui/tema'

/** Três pessoas num círculo preto: o grupo da obra, para não confundir com as iniciais de alguém. */
export function AvatarDoGrupo({ tamanho = 36 }: { tamanho?: number }) {
  return (
    <View accessibilityLabel="Grupo da obra" style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: tema.primaria, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={tamanho * 0.62} height={tamanho * 0.62} viewBox="0 0 24 24" fill="none" stroke={tema.branco} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M12 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6.5 19c0-3 2.5-4.8 5.5-4.8s5.500 1.8 5.500 4.8M5.200 11.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400M2 16.500c0-2 1.400-3.300 3.500-3.400M18.800 11.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400M22 16.500c0-2-1.400-3.300-3.500-3.400" />
      </Svg>
    </View>
  )
}
