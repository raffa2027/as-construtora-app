import { useLocalSearchParams } from 'expo-router'
import { ObraCompletaTela } from '@/telas/OrcamentoTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <ObraCompletaTela obraId={String(obraId)} />
}
