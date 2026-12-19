import { useLocalSearchParams } from 'expo-router'
import { DocumentosDeVendasDaObra } from '@/telas/VendasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <DocumentosDeVendasDaObra obraId={parametro(obraId)} />
}
