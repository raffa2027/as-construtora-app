import { useLocalSearchParams } from 'expo-router'
import { FormularioAtendimento } from '@/telas/PosObraTelas'

/** `novo` abre o formulário em branco; qualquer outro valor é o id de um atendimento. */
export default function Pagina() {
  const { obraId, atendimentoId } = useLocalSearchParams<{ obraId: string; atendimentoId: string }>()
  return <FormularioAtendimento obraId={String(obraId)} atendimentoId={atendimentoId === 'novo' ? null : String(atendimentoId)} />
}
