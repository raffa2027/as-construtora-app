import { useLocalSearchParams } from 'expo-router'
import { ReceberTela } from '@/telas/ReceberTela'

export default function Rota() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <ReceberTela id={id ?? ''} />
}
