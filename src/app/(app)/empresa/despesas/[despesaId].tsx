import { useLocalSearchParams } from 'expo-router'
import { DespesaDetalhe } from '@/telas/DespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { despesaId } = useLocalSearchParams<{ despesaId: string }>()
  return <DespesaDetalhe obraId={null} despesaId={parametro(despesaId)} />
}
