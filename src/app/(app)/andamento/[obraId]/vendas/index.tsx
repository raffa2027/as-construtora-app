import { useLocalSearchParams } from 'expo-router'
import { VendasDaObra } from '@/telas/VendasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <VendasDaObra obraId={parametro(obraId)} />
}
