import { usePathname, useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { alertasDoUsuario } from '@/domain/alertas'
import { totalDeNaoLidas } from '@/domain/conversas'
import { useSessao } from '@/estado/sessao'
import { hojeLocal } from '@/telas/hoje'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { Icone } from '@/ui/menuLateral'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** A barra do celular: Início, Alertas, Conversas e o Menu, que abre o menu lateral. */
export function BarraDeBaixo({ avisosDoMenu, menuAberto, onMenu }: { avisosDoMenu: number; menuAberto: boolean; onMenu: () => void }) {
  const router = useRouter()
  const caminho = usePathname()
  const insets = useSafeAreaInsets()
  const { base, usuario, perfil } = useSessao()
  const alertas = base && usuario && perfil ? alertasDoUsuario(base, usuario, perfil, hojeLocal()).length : 0
  const conversas = base && usuario ? totalDeNaoLidas(base, usuario.id) : 0
  const itens = [
    { id: 'inicio', nome: 'Início', contagem: 0, marcado: !menuAberto && caminho === '/', abrir: () => router.dismissTo('/') },
    { id: 'alertas', nome: 'Alertas', contagem: alertas, marcado: !menuAberto && caminho === '/alertas', abrir: () => router.navigate('/alertas') },
    { id: 'conversas', nome: 'Conversas', contagem: conversas, marcado: !menuAberto && caminho.includes('conversas'), abrir: () => router.navigate('/conversas') },
    { id: 'abrir', nome: 'Menu', contagem: avisosDoMenu, marcado: menuAberto, abrir: onMenu },
  ] as const
  return (
    <View style={[estilos.barra, { paddingBottom: Math.max(insets.bottom - 8, 6) }]}>
      {itens.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={item.contagem ? `${item.nome}, ${item.contagem} avisos` : item.nome}
          accessibilityState={{ selected: item.marcado }}
          testID={item.id === 'abrir' ? 'menu-abrir' : `barra-${item.id}`}
          onPress={item.abrir}
          style={estilos.item}
        >
          <View>
            <Icone nome={item.id === 'abrir' ? 'menu' : item.id} cor={tema.tinta} traco={item.marcado ? 2.4 : 1.4} />
            {item.contagem ? <View style={estilos.aviso}><Text escalaMaxima={1} style={estilos.avisoTexto}>{item.contagem > 99 ? '99+' : item.contagem}</Text></View> : null}
          </View>
          <Text escalaMaxima={1.1} style={[estilos.nome, item.marcado && estilos.nomeMarcado]}>{item.nome}</Text>
        </Pressable>
      ))}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  barra: { flexDirection: 'row', backgroundColor: tema.branco, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 7 },
  item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 44 },
  nome: { ...tipografia.texto, color: tema.tinta, fontSize: 11 },
  nomeMarcado: { ...tipografia.titulo, color: tema.tinta, fontSize: 11 },
  aviso: { position: 'absolute', top: -5, right: -11, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: tema.perigo, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  avisoTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 10 },
}))
