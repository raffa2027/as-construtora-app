import { useRouter } from 'expo-router'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { useFormulario } from '@/telas/usarFormulario'
import { Filtros } from '@/ui/lista'

/**
 * As duas abas das despesas, da empresa (administrativas) ou de uma obra: onde se lança e o resumo por grupo e categoria.
 * O resumo é só do administrador; quem não pode vê a tela de lançamentos sem abas.
 */
export function AbasDeDespesas({ ativa, obraId }: { ativa: 'lancamentos' | 'resumo'; obraId: string | null }) {
  const router = useRouter()
  const { base, usuario } = useFormulario()
  if (!base || !usuario || !podeGerirCategorias(base, usuario.id)) return null
  const raiz = obraId ? `/andamento/${obraId}/despesas` : '/empresa/despesas'
  return (
    <Filtros
      valor={ativa}
      onChange={(valor) => { if (valor !== ativa) router.replace(valor === 'resumo' ? `${raiz}/resumo` : raiz) }}
      opcoes={[{ valor: 'lancamentos', nome: 'Lançamentos' }, { valor: 'resumo', nome: 'Resumo' }]}
    />
  )
}
