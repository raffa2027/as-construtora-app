import { useLocalSearchParams } from 'expo-router'
import { ResumoDespesasTela } from '@/telas/ResumoDespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <ResumoDespesasTela obraId={parametro(obraId)} />
}
