import { useLocalSearchParams } from 'expo-router'
import { FormularioUnidade } from '@/telas/ObrasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ obraId: string; unidadeId: string }>()
  return <FormularioUnidade obraId={parametro(params.obraId)} unidadeId={parametro(params.unidadeId)} />
}
