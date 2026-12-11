import { useLocalSearchParams } from 'expo-router'
import { NotasEPedidos } from '@/telas/NotasTela'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <NotasEPedidos obraId={String(obraId)} />
}
