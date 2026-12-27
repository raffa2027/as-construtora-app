import { useLocalSearchParams } from 'expo-router'
import { CategoriasDespesaTela } from '@/telas/CategoriasDespesaTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { novo, grupo } = useLocalSearchParams<{ novo?: string; grupo?: string }>()
  return <CategoriasDespesaTela novaCategoria={parametro(novo) === '1'} noGrupo={parametro(grupo) || null} />
}
