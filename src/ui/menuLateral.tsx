import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import type { IconeMenu, ItemMenu } from '@/domain/menu'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const CHAVE = 'as-obras.menu-recolhido.v1'

/** Desenhos em traço, numa grade de 24 por 24. */
const TRACOS: Record<IconeMenu | 'recolher' | 'abrir', string> = {
  inicio: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
  alertas: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  conversas: 'M4 4h16v12H9l-5 4z',
  configuracoes: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  usuarios: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M17 14.3c2.4.7 4 2.9 4 5.7',
  perfis: 'M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  obras: 'M4 21V5l8-2v18M12 9h8v12M2 21h20M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2',
  'documentos-empresa': 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  'documentos-obras': 'M3 6h6l2 2h10v11H3zM7 13h10M7 16h6',
  parceiros: 'M4 5h16v14H4zM9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16c.5-1.7 1.6-2.5 3-2.5s2.5.8 3 2.5M14 10h4M14 14h4',
  recolher: 'M15 5l-7 7 7 7',
  abrir: 'M9 5l7 7-7 7',
}

function Icone({ nome, cor }: { nome: keyof typeof TRACOS; cor: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d={TRACOS[nome]} stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function MenuLateral({ itens, ativo, avisos, onAbrir }: {
  itens: ItemMenu[]
  ativo: IconeMenu
  /** Quantidade mostrada sobre o item Alertas. */
  avisos: number
  onAbrir: (item: ItemMenu) => void
}) {
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const largo = width >= 700
  const [escolha, setEscolha] = useState<boolean | null>(null)
  useEffect(() => {
    void AsyncStorage.getItem(CHAVE).then((valor) => {
      if (valor !== null) setEscolha(valor === 'sim')
    })
  }, [])
  // Sem escolha da pessoa, o celular começa recolhido para sobrar espaço para as obras.
  const recolhido = escolha ?? !largo

  function alternar() {
    setEscolha(!recolhido)
    void AsyncStorage.setItem(CHAVE, !recolhido ? 'sim' : 'nao')
  }

  return (
    <View style={[estilos.menu, { width: recolhido ? 76 : largo ? 240 : 168, paddingBottom: insets.bottom + 4 }]}>
      <ScrollView>
        {itens.map((item) => {
          const marcado = item.id === ativo
          const cor = marcado ? tema.sobrePrimaria : tema.tinta
          const contagem = item.id === 'alertas' && avisos > 0 ? avisos : 0
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={contagem ? `${item.titulo}, ${contagem}` : item.titulo}
              testID={`menu-${item.id}`}
              onPress={() => onAbrir(item)}
              style={({ pressed }) => [estilos.item, recolhido && estilos.itemRecolhido, marcado && estilos.itemAtivo, pressed && estilos.apertado]}
            >
              <View>
                <Icone nome={item.id} cor={cor} />
                {contagem ? (
                  <View style={estilos.contagem}>
                    <Text style={estilos.contagemTexto}>{contagem > 99 ? '99+' : contagem}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[recolhido ? estilos.curto : estilos.titulo, { color: cor }]} numberOfLines={2}>
                {recolhido ? item.curto : item.titulo}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recolhido ? 'Abrir menu' : 'Recolher menu'}
        testID="menu-recolher"
        onPress={alternar}
        style={[estilos.item, recolhido && estilos.itemRecolhido, estilos.rodape]}
      >
        <Icone nome={recolhido ? 'abrir' : 'recolher'} cor={tema.tinta} />
        <Text style={recolhido ? estilos.curto : estilos.titulo}>{recolhido ? 'Abrir' : 'Recolher menu'}</Text>
      </Pressable>
    </View>
  )
}

const estilos = StyleSheet.create({
  menu: { backgroundColor: tema.branco, borderRightWidth: 1, borderRightColor: tema.borda },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  itemRecolhido: { flexDirection: 'column', justifyContent: 'center', gap: 3, paddingHorizontal: 2, minHeight: 58 },
  itemAtivo: { backgroundColor: tema.primaria },
  apertado: { opacity: 0.7 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, flex: 1 },
  curto: { ...tipografia.texto, color: tema.tinta, fontSize: 10, textAlign: 'center' },
  rodape: { borderTopWidth: 1, borderTopColor: tema.borda },
  contagem: { position: 'absolute', top: -6, right: -10, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: tema.perigo, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  contagemTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 10 },
})
