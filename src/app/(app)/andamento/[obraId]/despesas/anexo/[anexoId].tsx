import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDaDespesa } from '@/telas/DespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerAnexoDaDespesa obraId={obraId ? parametro(obraId) : ''} anexoId={parametro(anexoId)} />
}
