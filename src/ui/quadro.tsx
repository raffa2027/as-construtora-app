import { estilosDoTema } from '@/ui/estilosDoTema'
import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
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

const estilos = estilosDoTema(() => ({
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  faixa: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 7 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, flex: 1 },
  direita: { flexDirection: 'row', gap: 4 },
  corpo: { paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 },
  empilhada: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
  linhaAberta: { backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  alerta: { ...tipografia.titulo, color: tema.perigo },
}))

/** Um assunto fechado numa linha, que abre ali mesmo ao tocar. Com `embaixo`, o resumo (mais longo) fica sob o título. */
export function Secao({ titulo, detalhe, alerta, embaixo, aberta, onAlternar, children }: { titulo: string; detalhe?: string; alerta?: boolean; embaixo?: boolean; aberta: boolean; onAlternar: () => void; children: ReactNode }) {
  return (
    <View style={estilos.quadro}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={onAlternar} style={[estilos.linha, embaixo && estilos.empilhada, embaixo && aberta && estilos.linhaAberta]}>
        <Text style={[estilos.titulo, embaixo && { flex: 0 }]}>{`${aberta ? '▾' : '▸'} ${titulo}`}</Text>
        {detalhe ? <Text style={[estilos.detalhe, alerta && estilos.alerta]}>{detalhe}</Text> : null}
      </Pressable>
      {aberta ? <View style={estilos.corpo}>{children}</View> : null}
    </View>
  )
}
