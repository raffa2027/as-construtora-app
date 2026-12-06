import { useLocalSearchParams } from 'expo-router'
import { DiarioDaObra } from '@/telas/DiarioTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <DiarioDaObra obraId={String(obraId)} />
}
