import { useLocalSearchParams } from 'expo-router'
import { FormularioDiario } from '@/telas/DiarioTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, data } = useLocalSearchParams<{ obraId: string; data?: string }>()
  return <FormularioDiario obraId={String(obraId)} data={parametro(data)} />
}
