import { useLocalSearchParams } from 'expo-router'
import { DespesaDetalhe } from '@/telas/DespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, despesaId } = useLocalSearchParams<{ obraId: string; despesaId: string }>()
  return <DespesaDetalhe obraId={parametro(obraId)} despesaId={parametro(despesaId)} />
}
