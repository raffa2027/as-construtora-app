import { useLocalSearchParams } from 'expo-router'
import { DespesasDaObra } from '@/telas/DespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <DespesasDaObra obraId={parametro(obraId)} />
}
