import { useEffect } from 'react'
import { BackHandler, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { escolherTamanhoDaLetra, TAMANHOS_DA_LETRA, useTamanhoDaLetra } from '@/estado/tamanhoDaLetra'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { folgaDoTopo } from '@/ui/folgaDoTopo'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** Abre ao tocar nas iniciais de quem entrou: tamanho da letra, a própria conta e Sair. */
export function MenuDaConta({ nome, onFechar, onConta, onSair }: { nome: string; onFechar: () => void; onConta: () => void; onSair?: () => void }) {
  const insets = useSafeAreaInsets()
  const tamanho = useTamanhoDaLetra()
  useEffect(() => {
    const voltarDoAparelho = BackHandler.addEventListener('hardwareBackPress', () => { onFechar(); return true })
    return () => voltarDoAparelho.remove()
  }, [onFechar])
  return (
    <View style={estilos.camada}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar" style={estilos.veu} onPress={onFechar} />
      <View style={[estilos.quadro, { top: insets.top + folgaDoTopo + 56 }]} testID="menu-da-conta">
        <Text style={estilos.nome} numberOfLines={1}>{nome}</Text>
        <Text style={estilos.titulo}>Tamanho da letra</Text>
        <View style={estilos.tamanhos}>
          {TAMANHOS_DA_LETRA.map((item) => {
            const marcado = item.id === tamanho
            return (
              <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: marcado }} testID={`letra-${item.id}`} onPress={() => escolherTamanhoDaLetra(item.id)} style={[estilos.tamanho, marcado && estilos.tamanhoMarcado]}>
                <Text escalaMaxima={1} style={[estilos.amostra, { fontSize: 16 * item.escala }, marcado && estilos.textoMarcado]}>Aa</Text>
                <Text escalaMaxima={1} style={[estilos.tamanhoNome, marcado && estilos.textoMarcado]}>{item.nome}</Text>
              </Pressable>
            )
          })}
        </View>
        <Pressable accessibilityRole="button" testID="abrir-minha-conta" onPress={() => { onFechar(); onConta() }} style={estilos.linha}>
          <Text style={estilos.linhaTexto}>Minha conta</Text>
        </Pressable>
        {onSair ? (
          <Pressable accessibilityRole="button" testID="sair" onPress={() => { onFechar(); onSair() }} style={estilos.linha}>
            <Text style={estilos.linhaTexto}>Sair</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  camada: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 30 },
  veu: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  quadro: { position: 'absolute', right: 12, width: 290, backgroundColor: tema.branco, borderRadius: 12, borderTopWidth: 4, borderTopColor: tema.dourado, padding: 14, gap: 10 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  titulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  tamanhos: { flexDirection: 'row', gap: 8 },
  tamanho: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, minHeight: 58, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: tema.borda },
  tamanhoMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  amostra: { ...tipografia.titulo, color: tema.tinta },
  tamanhoNome: { ...tipografia.texto, color: tema.tinta, fontSize: 12 },
  textoMarcado: { color: tema.sobrePrimaria },
  linha: { minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: tema.borda },
  linhaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
}))
