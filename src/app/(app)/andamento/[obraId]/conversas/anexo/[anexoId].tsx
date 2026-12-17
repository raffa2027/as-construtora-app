import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDaConversa } from '@/telas/ConversasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerAnexoDaConversa obraId={parametro(obraId)} anexoId={parametro(anexoId)} />
}
