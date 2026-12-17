import { useLocalSearchParams } from 'expo-router'
import { ConversasDaObra } from '@/telas/ConversasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <ConversasDaObra obraId={parametro(obraId)} />
}
