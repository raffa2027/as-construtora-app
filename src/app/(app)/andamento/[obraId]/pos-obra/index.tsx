import { useLocalSearchParams } from 'expo-router'
import { PosObraDaObra } from '@/telas/PosObraTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <PosObraDaObra obraId={String(obraId)} />
}
