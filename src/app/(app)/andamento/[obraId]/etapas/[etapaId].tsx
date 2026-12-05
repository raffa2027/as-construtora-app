import { useLocalSearchParams } from 'expo-router'
import { FormularioEtapa } from '@/telas/CronogramaTelas'

export default function Pagina() {
  const { obraId, etapaId } = useLocalSearchParams<{ obraId: string; etapaId: string }>()
  return <FormularioEtapa obraId={String(obraId)} etapaId={etapaId === 'nova' ? null : String(etapaId)} />
}
