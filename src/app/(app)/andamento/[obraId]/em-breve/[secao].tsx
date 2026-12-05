import { useLocalSearchParams } from 'expo-router'
import { SecaoEmBreve } from '@/telas/AndamentoTelas'

export default function Pagina() {
  const { obraId, secao } = useLocalSearchParams<{ obraId: string; secao: string }>()
  return <SecaoEmBreve obraId={String(obraId)} secao={String(secao)} />
}
