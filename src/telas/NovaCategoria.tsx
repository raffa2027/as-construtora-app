import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useRef } from 'react'
import { Pressable } from 'react-native'
import { categoriasParaLancar, podeGerirCategorias } from '@/domain/categoriasDespesa'
import type { CategoriaDespesa } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { ficha } from '@/ui/ficha'
import { Text } from '@/ui/texto'

/** "+ Cadastrar nova categoria" embaixo do campo: abre o cadastro e, na volta, escolhe a categoria criada. Só o administrador. */
export function NovaCategoria({ uso, grupoId, onCriada }: { uso: 'obra' | 'empresa'; grupoId?: string | null; onCriada: (categoria: CategoriaDespesa) => void }) {
  const { base, usuario } = useSessao()
  const router = useRouter()
  // As categorias que já existiam quando se abriu o cadastro.
  const antes = useRef<string[] | null>(null)

  useFocusEffect(useCallback(() => {
    const anteriores = antes.current
    if (!anteriores || !base) return
    antes.current = null
    const nova = categoriasParaLancar(base, uso).find((item) => !anteriores.includes(item.categoria.id))
    if (nova) onCriada(nova.categoria)
  }, [base, uso, onCriada]))

  if (!base || !usuario || !podeGerirCategorias(base, usuario.id)) return null
  return (
    <Pressable accessibilityRole="button" hitSlop={8} testID="nova-categoria-no-lancamento" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
      onPress={() => {
        antes.current = base.categoriasDespesa.map((item) => item.id)
        router.push(grupoId ? `/cadastros/categorias-despesa?novo=1&grupo=${grupoId}` : '/cadastros/categorias-despesa?novo=1')
      }}>
      <Text style={[ficha.forte, { textDecorationLine: 'underline' }]}>+ Cadastrar nova categoria</Text>
    </Pressable>
  )
}
