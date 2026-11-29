import { useLocalSearchParams } from 'expo-router'
import { DetalheObra } from '@/telas/ObrasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ obraId: string }>()
  return <DetalheObra obraId={parametro(params.obraId)} />
}
