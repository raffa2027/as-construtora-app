import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDoRecebimento } from '@/telas/RecebimentosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerAnexoDoRecebimento obraId={parametro(obraId)} anexoId={parametro(anexoId)} />
}
