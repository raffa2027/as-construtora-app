import { useLocalSearchParams } from 'expo-router'
import { VendaDaUnidade } from '@/telas/VendasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, unidadeId } = useLocalSearchParams<{ obraId: string; unidadeId: string }>()
  return <VendaDaUnidade obraId={parametro(obraId)} unidadeId={parametro(unidadeId)} />
}
