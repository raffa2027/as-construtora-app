import { useLocalSearchParams } from 'expo-router'
import { DetalheDiario } from '@/telas/DiarioTelas'

export default function Pagina() {
  const { obraId, diarioId } = useLocalSearchParams<{ obraId: string; diarioId: string }>()
  return <DetalheDiario obraId={String(obraId)} diarioId={String(diarioId)} />
}
