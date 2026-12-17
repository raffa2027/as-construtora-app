import { useLocalSearchParams } from 'expo-router'
import { ConversaTela } from '@/telas/ConversasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, chave } = useLocalSearchParams<{ obraId: string; chave: string }>()
  return <ConversaTela obraId={parametro(obraId)} chave={parametro(chave)} />
}
