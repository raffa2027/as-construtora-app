import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { useFormulario } from '@/telas/usarFormulario'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

export type AbaDeDespesas = 'lancamentos' | 'recorrentes' | 'resumo'

/**
 * As abas das despesas, da empresa (administrativas) ou de uma obra: onde se lança, as contas que se repetem (só na empresa) e o resumo.
 * Resumo e recorrentes são só do administrador; quem não pode vê a tela de lançamentos sem abas.
 */
export function AbasDeDespesas({ ativa, obraId }: { ativa: AbaDeDespesas; obraId: string | null }) {
  const router = useRouter()
  const { base, usuario } = useFormulario()
  if (!base || !usuario || !podeGerirCategorias(base, usuario.id)) return null
  const raiz = obraId ? `/andamento/${obraId}/despesas` : '/empresa/despesas'
  const abas: [AbaDeDespesas, string, string][] = [
    ['lancamentos', 'Lançamentos', raiz],
    ...(obraId ? [] : [['recorrentes', 'Recorrentes', '/cadastros/contas-recorrentes'] as [AbaDeDespesas, string, string]]),
    ['resumo', 'Resumo', `${raiz}/resumo`],
  ]
  return (
    <View style={estilos.abas}>
      {abas.map(([chave, nome, rota]) => (
        <Pressable key={chave} accessibilityRole="tab" accessibilityState={{ selected: ativa === chave }} onPress={() => { if (chave !== ativa) router.replace(rota) }} style={[estilos.aba, ativa === chave && estilos.marcada]} testID={`aba-despesas-${chave}`}>
          <Text style={[estilos.texto, ativa === chave && { color: tema.branco }]} numberOfLines={1}>{nome}</Text>
        </Pressable>
      ))}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  abas: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  aba: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  marcada: { backgroundColor: tema.primaria },
  texto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
}))
