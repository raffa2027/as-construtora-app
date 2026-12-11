import { useLocalSearchParams } from 'expo-router'
import { ComparativoDaObra } from '@/telas/ComparativoTela'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <ComparativoDaObra obraId={String(obraId)} />
}
