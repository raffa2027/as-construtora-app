import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDeVenda } from '@/telas/VendasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerAnexoDeVenda obraId={parametro(obraId)} anexoId={parametro(anexoId)} />
}
