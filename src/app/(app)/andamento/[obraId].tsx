import { useLocalSearchParams } from 'expo-router'
import { AndamentoObra } from '@/telas/AndamentoTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <AndamentoObra obraId={String(obraId)} />
}
