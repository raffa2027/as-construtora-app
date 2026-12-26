import { useLocalSearchParams } from 'expo-router'
import { DespesasDaObra } from '@/telas/DespesasTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, atendimento } = useLocalSearchParams<{ obraId: string; atendimento?: string }>()
  return <DespesasDaObra obraId={parametro(obraId)} atendimentoId={parametro(atendimento) || null} />
}
