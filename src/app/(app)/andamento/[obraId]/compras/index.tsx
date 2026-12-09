import { useLocalSearchParams } from 'expo-router'
import { ComprasDaObra } from '@/telas/ComprasTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <ComprasDaObra obraId={String(obraId)} />
}
