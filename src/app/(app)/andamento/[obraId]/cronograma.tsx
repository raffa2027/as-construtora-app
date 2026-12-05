import { useLocalSearchParams } from 'expo-router'
import { Cronograma } from '@/telas/CronogramaTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <Cronograma obraId={String(obraId)} />
}
