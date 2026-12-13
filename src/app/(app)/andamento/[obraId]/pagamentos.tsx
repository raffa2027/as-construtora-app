import { useLocalSearchParams } from 'expo-router'
import { PagamentosDaObra } from '@/telas/PagamentosTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <PagamentosDaObra obraId={parametro(obraId)} />
}
