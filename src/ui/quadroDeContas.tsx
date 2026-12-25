import { estilosDoTema } from '@/ui/estilosDoTema'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { formatarMoeda } from '@/domain/datas'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const semCifrao = (valor: number) => formatarMoeda(valor).replace(/^R\$\s?/, '')

/** O resumo de um lado do dinheiro: vencidos, a vencer, total e o que já foi pago ou recebido. */
export function QuadroDeContas({ titulo, vencidos, aVencer, semData, total, rotuloFeito, feito, onAbrir, onAbrirFeito, style }: {
  titulo: string
  vencidos: number
  aVencer: number
  /** Só aparece quando há valor previsto sem data. */
  semData?: number
  total: number
  rotuloFeito: string
  feito: number
  onAbrir: () => void
  onAbrirFeito: () => void
  style?: StyleProp<ViewStyle>
}) {
  const linhas: [string, number][] = [['Vencidos', vencidos], ['A vencer', aVencer], ...(semData ? [['Sem data', semData] as [string, number]] : []), ['Total', total]]
  return (
    <View style={[estilos.quadro, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={titulo} onPress={onAbrir}>
        <Text style={estilos.titulo}>{titulo}</Text>
        {linhas.map(([rotulo, valor]) => {
          const cor = rotulo === 'Vencidos' ? { color: tema.perigo } : null
          return (
            <View key={rotulo} style={[estilos.linha, rotulo === 'Total' && estilos.total]}>
              <Text style={[estilos.rotulo, cor]}>{rotulo}</Text>
              <Text style={[estilos.valor, cor]} numberOfLines={1} adjustsFontSizeToFit>{semCifrao(valor)}</Text>
            </View>
          )
        })}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={rotuloFeito} onPress={onAbrirFeito} style={[estilos.linha, estilos.feito]}>
        <Text style={estilos.rotulo}>{rotuloFeito}</Text>
        <Text style={estilos.valor} numberOfLines={1} adjustsFontSizeToFit>{semCifrao(feito)}</Text>
      </Pressable>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  quadro: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  titulo: { ...tipografia.titulo, color: tema.branco, backgroundColor: tema.primaria, fontSize: 13, textAlign: 'center', paddingVertical: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  total: { borderTopWidth: 2, borderTopColor: tema.primaria },
  feito: { backgroundColor: tema.douradoFundo },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, flexShrink: 1, textAlign: 'right' },
}))
