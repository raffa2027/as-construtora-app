import { Pressable, View } from 'react-native'
import { escolherTamanhoDaLetra, TAMANHOS_DA_LETRA, useTamanhoDaLetra } from '@/estado/tamanhoDaLetra'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** Os três tamanhos de letra, com a amostra de cada um. Vale neste aparelho. */
export function EscolhaDoTamanho() {
  const tamanho = useTamanhoDaLetra()
  return (
    <View style={estilos.tamanhos}>
      {TAMANHOS_DA_LETRA.map((item) => {
        const marcado = item.id === tamanho
        return (
          <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: marcado }} testID={`letra-${item.id}`} onPress={() => escolherTamanhoDaLetra(item.id)} style={[estilos.tamanho, marcado && estilos.tamanhoMarcado]}>
            <Text escalaMaxima={1} style={[estilos.amostra, { fontSize: 16 * item.escala }, marcado && estilos.textoMarcado]}>Aa</Text>
            <Text escalaMaxima={1} style={[estilos.nome, marcado && estilos.textoMarcado]}>{item.nome}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  tamanhos: { flexDirection: 'row', gap: 8 },
  tamanho: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, minHeight: 58, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: tema.borda },
  tamanhoMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  amostra: { ...tipografia.titulo, color: tema.tinta },
  nome: { ...tipografia.texto, color: tema.tinta, fontSize: 12 },
  textoMarcado: { color: tema.sobrePrimaria },
}))
