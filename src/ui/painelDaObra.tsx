import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { ritmoDaObra } from '@/domain/andamento'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const LARANJA = '#E07B24'

/** Cor do anel pelo ritmo: verde em 100%, dourado em dia, laranja até a tolerância e vermelho além dela. Sem previsto, vale como em dia. */
export function corDoAnel(valor: number, previsto: number | null): string {
  const ritmo = ritmoDaObra(valor, previsto)
  if (ritmo === 'concluida') return tema.sucesso
  if (ritmo === 'atrasada') return tema.perigo
  return ritmo === 'atencao' ? LARANJA : tema.dourado
}

/** Anel do avanço, com o percentual no meio. Arredonda para baixo: 99,6% não vira 100%. */
export function Anel({ valor, previsto, tamanho }: { valor: number; previsto: number | null; tamanho: number }) {
  const traco = Math.round(tamanho / 10)
  const raio = (tamanho - traco) / 2
  const volta = 2 * Math.PI * raio
  const parte = Math.max(0, Math.min(100, valor)) / 100
  return (
    <View style={{ width: tamanho, height: tamanho, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={tamanho} height={tamanho} style={{ position: 'absolute' }}>
        <Circle cx={tamanho / 2} cy={tamanho / 2} r={raio} stroke={tema.fio} strokeWidth={traco} fill="none" />
        {parte > 0 ? <Circle cx={tamanho / 2} cy={tamanho / 2} r={raio} stroke={corDoAnel(valor, previsto)} strokeWidth={traco} fill="none" strokeDasharray={[volta * parte, volta]} transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`} /> : null}
      </Svg>
      <Text style={[estilos.percentual, { fontSize: Math.round(tamanho / 4.6) }]}>{`${Math.floor(valor)}%`}</Text>
    </View>
  )
}

/** Quadro branco com a faixa dourada em cima: o bloco da tela inicial e do resumo da obra. */
export function QuadroDoPainel({ children, onPress, testID, rotulo, style }: { children: ReactNode; onPress?: () => void; testID?: string; rotulo?: string; style?: object }) {
  if (!onPress) return <View style={[estilos.quadro, style]}>{children}</View>
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} testID={testID} onPress={onPress} style={({ pressed }) => [estilos.quadro, style, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  )
}

const estilos = estilosDoTema(() => ({
  percentual: { ...tipografia.titulo, color: tema.tinta, fontVariant: ['tabular-nums'] },
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderTopWidth: 4, borderTopColor: tema.dourado, borderRadius: 10, padding: 10 },
}))
