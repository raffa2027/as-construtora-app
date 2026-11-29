import { useLocalSearchParams } from 'expo-router'
import { FormularioObra } from '@/telas/ObrasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ obraId: string }>()
  return <FormularioObra obraId={parametro(params.obraId)} />
}
