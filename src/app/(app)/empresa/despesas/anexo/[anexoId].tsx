import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDaDespesa } from '@/telas/DespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { anexoId } = useLocalSearchParams<{ anexoId: string }>()
  return <VerAnexoDaDespesa obraId={null} anexoId={parametro(anexoId)} />
}
