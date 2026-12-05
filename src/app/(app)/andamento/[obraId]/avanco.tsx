import { useLocalSearchParams } from 'expo-router'
import { AvancoSemanal } from '@/telas/AvancoTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <AvancoSemanal obraId={String(obraId)} />
}
