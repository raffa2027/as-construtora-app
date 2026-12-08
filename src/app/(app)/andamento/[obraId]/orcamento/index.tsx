import { useLocalSearchParams } from 'expo-router'
import { OrcamentoDaObra } from '@/telas/OrcamentoTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <OrcamentoDaObra obraId={String(obraId)} />
}
