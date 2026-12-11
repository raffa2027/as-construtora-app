import { useLocalSearchParams } from 'expo-router'
import { EstoqueDaObra } from '@/telas/EstoqueTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <EstoqueDaObra obraId={String(obraId)} />
}
